import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { ApiPriceDetails } from "./ApiPriceDetails";
import { apiPriceReference, apiPriceScope, formatApiAmount } from "./apiPrices";
import { COMPARISON_PAIRS } from "./comparisons";
import type { SiteData } from "./types";

const data: SiteData = JSON.parse(readFileSync(new URL("../public/data/site.json", import.meta.url), "utf8"));
const original = JSON.parse(readFileSync(new URL("../../upstream/derived/points.json", import.meta.url), "utf8"));

test("Homepage publishes the latest Tokenews record date and preserves upstream provenance separately", () => {
  const explorer = JSON.parse(readFileSync(new URL("../public/data/explorer.json", import.meta.url), "utf8"));
  const estimates = JSON.parse(readFileSync(new URL("../../data/subscription-estimates/current.json", import.meta.url), "utf8"));
  const dates = [
    ...data.models!.map(m => m.checkedAt),
    ...Object.values(data.leaderboardCoverage!).map(board => board.checkedAt),
    ...Object.values(data.apiPrices!.models).map(m => m.checkedAt),
    ...data.codingPlanReviews!.map(r => r.checkedAt),
    data.codingPlanUpdatedAt,
    estimates.checkedAt,
  ].filter(Boolean).sort();
  assert.equal(explorer.siteUpdatedAt, dates.at(-1));
  assert.equal(explorer.siteUpdatedAt, data.siteUpdatedAt);
  assert.equal(explorer.generatedAt, original.generatedAt);
});

test("Current references leave all adopted points, historical list prices and snapshot dates intact", () => {
  const before = structuredClone(data.points);
  const archived = data.supersededPoints ?? [];
  const archivedIds = new Set(archived.map(p=>p.id));
  for (const point of [...archived, ...data.points.filter(p=>!p.price_origin && !archivedIds.has(p.id))]) {
    const adopted = original.points.find((p: { id: string }) => p.id === point.id)!;
    for (const key of ["list_price", "list_blended_usd_per_mtok", "real_usd_per_mtok", "price_usd", "monthly_yi", "workload", "confidence", "data_date"] as const)
      assert.deepEqual(point[key], adopted[key], `${point.id}: ${key}`);
    apiPriceReference(data, point.model);
  }
  assert.equal(data.generatedAt, original.generatedAt);
  assert.deepEqual(data.points, before);
  assert.equal(data.apiPrices?.models["gpt-6.1-sol"].checkedAt, "2026-10-19");
});

test("The explicit default wins over a cheaper tier, cache prices are exact, and missing rates are not inferred", () => {
  const edited = structuredClone(data);
  const model = edited.apiPrices!.models["gpt-6.1-sol"];
  model.variants[1].rates.input = 0.01;
  assert.equal(apiPriceReference(edited, model.id)!.variant.id, model.defaultVariant);
  assert.equal(apiPriceReference(edited, model.id)!.prices.cached, 0.1);
  model.defaultVariant = model.variants[1].id;
  model.variants[1].rates.cachedInput = null;
  model.variants[1].currency = "EUR";
  const selected = apiPriceReference(edited, model.id)!;
  assert.equal(selected.variant.id, model.defaultVariant);
  assert.equal(selected.prices.cached, null);
  assert.equal(selected.blended, null, "unknown cache rates or FX must not produce a USD reference");
  assert.equal(formatApiAmount(null, "EUR"), "—");
  assert.equal(formatApiAmount(0, "EUR"), "€0");
  model.variants[1].rates = { input: 0, cachedInput: 0, cacheWrite: 0, output: 0 };
  model.variants[1].currency = "USD";
  assert.equal(apiPriceReference(edited, model.id)!.blended, 0, "an explicitly free reference stays zero, not missing");
});

test("Uncovered models retain upstream references, and genuinely missing models stay missing", () => {
  const without = { ...data, apiPrices: undefined };
  assert.equal(apiPriceReference(without, "claude-fable-5.1"), null);
  assert.equal(apiPriceReference(data, "claude-opus-4.8")!.origin, "upstream");
  assert.equal(apiPriceReference(data, "not-a-model"), null);
  const flash2026 = apiPriceReference(data, "gemini-3.8-flash", "2026-12-31")!;
  const flash2027 = apiPriceReference(data, "gemini-3.8-flash", "2027-01-01")!;
  assert.equal(flash2026.variant.rates.input, 0.75);
  assert.equal(flash2027.variant.rates.input, 1.5);
  assert.equal(flash2027.variant.rates.output, 7.5);
  const grok5 = apiPriceReference(data, "grok-5-beta", "2027-01-01")!;
  assert.equal(grok5.origin, "maintained");
  assert.deepEqual(grok5.variant.rates, { input: 1, cachedInput: 0.1, output: 3 });
  for (const pair of COMPARISON_PAIRS) for (const model of pair)
    assert.ok(apiPriceReference(data, model), `${model} in a curated comparison needs an API reference`);
});

test('Terra reference includes the reviewed cache-write fee instead of adding or omitting it',()=>{
  const ref=apiPriceReference(data,'gpt-6.1-terra')!;
  assert.ok(Math.abs(ref.blended!-.10475)<1e-12);
  assert.equal(ref.variant.context?.max,272000);
  assert.equal(ref.variant.rates.cacheWrite,1.25);
});

test("Shared API details expose every tier, conditions, write fees, source and verification date in all languages", () => {
  for (const lang of ["en", "zh", "ja"] as const) {
    const reference = apiPriceReference(data, "gpt-6-astra")!;
    const html = renderToStaticMarkup(<ApiPriceDetails reference={reference} lang={lang} />);
    assert.ok(html.includes("2026-10-19"));
    assert.ok(html.includes(reference.source!));
    assert.ok(html.includes("272,000") && html.includes("272,001"));
    assert.ok(html.includes("$12.5") && html.includes("$25"));
    assert.ok(html.includes(reference.recordUrl!));
    assert.ok(html.includes(apiPriceScope(reference.variant, lang)));
  }
  const qwen = apiPriceReference(data, "qwen3.8-max")!;
  assert.equal(qwen.variant.id, "singapore-implicit");
  assert.equal(qwen.variants.find((v) => v.id === "singapore-explicit")!.rates.cachedInput, 0.17);
  assert.ok(renderToStaticMarkup(<ApiPriceDetails reference={qwen} lang="zh" />).includes("context-cache"));
  assert.ok(renderToStaticMarkup(<ApiPriceDetails reference={qwen} lang="ja" />).includes("context-cache"));
});

test('Claude 5.2 references retain exact API prices and access caveats as upstream evidence evolves',()=>{
  const evidenceBefore=structuredClone({points:data.points,configurations:data.configurations,mappings:data.mappings});
  for (const family of ['fable','mythos']) {
    const id=`claude-${family}-5.2`;
    assert.ok(data.models?.some(m=>m.id===id));
    const ref=apiPriceReference(data,id)!;
    assert.equal(ref.origin,'maintained');
    assert.deepEqual(ref.variant.rates,{input:8,cachedInput:.2,cacheWrite:10,output:40});
    const record=data.apiPrices!.models[id];
    assert.equal(record.variants.find(v=>v.id==='standard-1h')!.rates.cacheWrite,16);
    assert.equal(record.variants.find(v=>v.id==='us-only-5m')!.rates.input,8.8);
    assert.equal(record.variants.find(v=>v.id==='batch')!.rates.output,20);
    assert.ok(record.notes!.en.includes(`claude-${family}-5-2`));
    // A reference lookup must not invent evidence, but new upstream evidence
    // is allowed. Absence in the release-day snapshot is not an invariant.
  }
  assert.match(data.apiPrices!.models['claude-mythos-5.2'].notes!.en,/requires approval/);
  assert.deepEqual({points:data.points,configurations:data.configurations,mappings:data.mappings},evidenceBefore);
});

test('Carbon reference rolls to regular pricing on December 1 without showing a future tier as current',()=>{
 const edited=structuredClone(data);
 const google=JSON.parse(readFileSync(new URL('../../data/api-prices/google.json',import.meta.url),'utf8'));
 const carbon=google.models.find((m:{id:string})=>m.id==='gemini-4-carbon');
 edited.apiPrices!.models[carbon.id]={...carbon,provider:'Google',recordUrl:'/data/api-prices/google.json'};
 assert.equal(apiPriceReference(edited,carbon.id,'2026-11-12'),null);
 const intro=apiPriceReference(edited,carbon.id,'2026-11-30')!;
 const regular=apiPriceReference(edited,carbon.id,'2026-12-01')!;
 assert.equal(intro.variant.id,'standard-intro');
 assert.equal(regular.variant.id,'standard-regular');
 assert.ok(Math.abs(intro.blended!-.197)<1e-12);
 assert.ok(Math.abs(regular.blended!-.394)<1e-12);
 for(const lang of ['en','zh','ja'] as const){
  const before=renderToStaticMarkup(<ApiPriceDetails reference={intro} lang={lang}/>);
  const after=renderToStaticMarkup(<ApiPriceDetails reference={regular} lang={lang}/>);
  assert.ok(before.includes(lang==='en'?'Future rate':lang==='ja'?'将来レート':'未来费率'));
  assert.ok(after.includes(lang==='en'?'Expired rate':lang==='ja'?'期限切れレート':'已过期费率'));
 }
});

test('a stale November bundle rolls Carbon chart price and mappings forward without a rebuild',async()=>{
 const {unpackData}=await import('./loadData');
 const snapshot=structuredClone(data);
 const schedule=snapshot.apiPointSchedules!.find(s=>s.alternatives[0].point.model==='gemini-4-carbon')!;
 assert.ok(schedule,'build ships the reviewed schedule');
 // Isolate this simulated November bundle from later launches.
 snapshot.apiPointSchedules=[schedule];
 const intro=schedule.alternatives[0].point,regular=schedule.alternatives[1].point;
 const originalPoint=snapshot.points.find(p=>schedule.pointIds.includes(p.id))!;
 snapshot.points=snapshot.points.map(p=>p.id===originalPoint.id?intro:p);
 snapshot.mappings=snapshot.mappings.map(m=>m.point_id===originalPoint.id?{...m,point_id:intro.id}:m);
 const before=structuredClone(snapshot);
 const november=unpackData(snapshot,'2026-11-30'),december=unpackData(snapshot,'2026-12-01');
 assert.ok(november.points.some(p=>p.id===intro.id));
 assert.ok(!december.points.some(p=>p.id===intro.id));
 assert.equal(december.points.find(p=>p.id===regular.id)!.real_usd_per_mtok,.394);
 const previousMappings=november.mappings.filter(m=>m.point_id===intro.id);
 assert.ok(previousMappings.length>0);
 assert.deepEqual(december.mappings.filter(m=>m.point_id===regular.id),previousMappings.map(m=>({...m,point_id:regular.id})));
 assert.deepEqual(snapshot,before,'runtime does not mutate downloaded history');
 assert.deepEqual(unpackData(december,'2026-12-01'),december,'repeated load is idempotent');
 assert.equal(december.points.find(p=>p.id===regular.id)!.note_en,regular.note_en);
 assert.match(regular.note_en!,/implicit caching/);
 assert.deepEqual(december.points.filter(p=>!schedule.pointIds.includes(p.id)),snapshot.points.filter(p=>!schedule.pointIds.includes(p.id)));
 const expired=structuredClone(snapshot);
 expired.apiPointSchedules!.find(s=>s.pointIds.includes(intro.id))!.alternatives.pop();
 const noCurrent=unpackData(expired,'2026-12-01');
 assert.ok(!noCurrent.points.some(p=>p.id===intro.id));
 assert.ok(!noCurrent.mappings.some(m=>m.point_id===intro.id));
 const overlap=structuredClone(snapshot);
 overlap.apiPointSchedules!.find(s=>s.pointIds.includes(intro.id))!.alternatives[1].validFrom='2026-11-30';
 assert.throws(()=>unpackData(overlap,'2026-11-30'),/Overlapping/);
});

test('GPT-6.2 Astra, GPT-6.2 Sol and Gemini 4 Neon publish exact official API rates and workloads', () => {
  const astra = apiPriceReference(data, 'gpt-6.2-astra', '2026-11-18')!;
  assert.equal(astra.origin, 'maintained');
  assert.equal(astra.variant.id, 'standard-short-30m');
  assert.deepEqual(astra.variant.rates, { input: 8, cachedInput: 0.4, cacheWrite: 10, output: 40 });
  assert.ok(Math.abs(astra.blended! - 0.838) < 1e-12);

  const sol = apiPriceReference(data, 'gpt-6.2-sol', '2026-11-18')!;
  assert.equal(sol.origin, 'maintained');
  assert.equal(sol.variant.id, 'standard-short-30m');
  assert.deepEqual(sol.variant.rates, { input: 2, cachedInput: 0.1, cacheWrite: 2.5, output: 10 });
  assert.ok(Math.abs(sol.blended! - 0.2095) < 1e-12);

  const neon = apiPriceReference(data, 'gemini-4-neon', '2026-11-18')!;
  assert.equal(neon.origin, 'maintained');
  assert.equal(neon.variant.id, 'standard');
  assert.deepEqual(neon.variant.rates, { input: 3, cachedInput: 0.15, output: 15 });
  assert.ok(Math.abs(neon.blended! - 0.2955) < 1e-12);
});

test('Qwen4 Max and Inkling 2 Mini publish exact official API rates', () => {
  const qwen4 = apiPriceReference(data, 'qwen4-max', '2026-11-22')!;
  assert.equal(qwen4.origin, 'maintained');
  assert.equal(qwen4.variant.id, 'singapore-implicit');
  assert.deepEqual(qwen4.variant.rates, { input: 1.5, cachedInput: 0.075, cacheWrite: 1.5, output: 4.5 });
  assert.ok(Math.abs(qwen4.blended! - 0.13275) < 1e-12);

  const inkling = apiPriceReference(data, 'inkling-2-mini', '2026-11-22')!;
  assert.equal(inkling.origin, 'maintained');
  assert.equal(inkling.variant.id, 'tinker-sampling');
  assert.deepEqual(inkling.variant.rates, { input: 0.15, cachedInput: 0.015, output: 0.5 });
  assert.ok(Math.abs(inkling.blended! - 0.0208) < 1e-12);
});

test('Multi-maker 2026-11-26 enrichment records exact official rates across flagships and fast tiers', () => {
  const opus55 = apiPriceReference(data, 'claude-opus-5.5', '2026-11-26')!;
  assert.equal(opus55.origin, 'maintained');
  assert.deepEqual(opus55.variant.rates, { input: 4, cachedInput: 0.2, cacheWrite: 5, output: 20 });

  const haiku55 = apiPriceReference(data, 'claude-haiku-5.5', '2026-11-26')!;
  assert.equal(haiku55.origin, 'maintained');
  assert.equal(haiku55.variant.context?.max, 100000);
  assert.deepEqual(haiku55.variant.rates, { input: 0.1, cachedInput: 0.01, cacheWrite: 0.125, output: 0.5 });

  const glm53 = apiPriceReference(data, 'glm-5.3', '2026-11-26')!;
  assert.equal(glm53.origin, 'maintained');
  assert.deepEqual(glm53.variant.rates, { input: 1.4, cachedInput: 0.26, output: 4.4 });

  const grok47 = apiPriceReference(data, 'grok-4.7', '2026-11-26')!;
  assert.equal(grok47.origin, 'maintained');
  assert.deepEqual(grok47.variant.rates, { input: 2, cachedInput: 0.5, output: 6 });

  const m3 = apiPriceReference(data, 'minimax-m3', '2026-11-26')!;
  assert.equal(m3.origin, 'maintained');
  assert.deepEqual(m3.variant.rates, { input: 0.3, cachedInput: 0.06, output: 1.2 });

  const v4pro = apiPriceReference(data, 'deepseek-v4-pro-0813', '2026-11-26')!;
  assert.equal(v4pro.origin, 'maintained');
  assert.deepEqual(v4pro.variant.rates, { input: 1.32, cachedInput: 0.044, output: 3.96 });

  const step5 = apiPriceReference(data, 'step-5-preview', '2026-11-26')!;
  assert.equal(step5.origin, 'maintained');
  assert.deepEqual(step5.variant.rates, { input: 1, cachedInput: 0.1, cacheWrite: 1, output: 2.7 });

  const hy4 = apiPriceReference(data, 'hy4', '2026-11-26')!;
  assert.equal(hy4.origin, 'maintained');
  assert.equal(hy4.variant.currency, 'CNY');
  assert.deepEqual(hy4.variant.rates, { input: 6, cachedInput: 0.3, output: 18 });

  const ember = apiPriceReference(data, 'muse-ember', '2026-11-26')!;
  assert.equal(ember.origin, 'maintained');
  assert.deepEqual(ember.variant.rates, { input: 0.1, cachedInput: 0.004, output: 0.5 });

  const gem35l = apiPriceReference(data, 'gemini-3.5-flash-lite', '2026-11-26')!;
  assert.equal(gem35l.origin, 'maintained');
  assert.deepEqual(gem35l.variant.rates, { input: 0.3, cachedInput: 0.03, output: 2.5 });

  const gpt56 = apiPriceReference(data, 'gpt-5.6-sol', '2026-11-26')!;
  assert.equal(gpt56.origin, 'maintained');
  assert.deepEqual(gpt56.variant.rates, { input: 4, cachedInput: 0.4, cacheWrite: 5, output: 20 });

  const solar4 = apiPriceReference(data, 'solar-pro-4', '2026-11-26')!;
  assert.equal(solar4.origin, 'maintained');
  assert.deepEqual(solar4.variant.rates, { input: 0.3, cachedInput: 0.06, output: 1.2 });
});

test('December 2026 enrichment records official rates for glm-5.4, minimax-m4, step-5, subq-savant-1.4, ergo-1.0 and qwen4-35b-a3b', () => {
  const glm54 = apiPriceReference(data, 'glm-5.4', '2026-12-04')!;
  assert.equal(glm54.origin, 'maintained');
  assert.deepEqual(glm54.variant.rates, { input: 1.4, cachedInput: 0.26, output: 4.4 });

  const m4 = apiPriceReference(data, 'minimax-m4', '2026-12-04')!;
  assert.equal(m4.origin, 'maintained');
  assert.deepEqual(m4.variant.rates, { input: 0.8, cachedInput: 0.05, output: 3.1 });

  const step5 = apiPriceReference(data, 'step-5', '2026-12-04')!;
  assert.equal(step5.origin, 'maintained');
  assert.deepEqual(step5.variant.rates, { input: 1, cachedInput: 0.1, cacheWrite: 1, output: 2.7 });

  const subq = apiPriceReference(data, 'subq-savant-1.4', '2026-12-04')!;
  assert.equal(subq.origin, 'maintained');
  assert.deepEqual(subq.variant.rates, { input: 0.1, cachedInput: 0.01, output: 0.5 });

  const ergo = apiPriceReference(data, 'ergo-1.0', '2026-12-04')!;
  assert.equal(ergo.origin, 'maintained');
  assert.deepEqual(ergo.variant.rates, { input: 1, cachedInput: null, output: 3 });

  const qwen35b = apiPriceReference(data, 'qwen4-35b-a3b', '2026-12-04')!;
  assert.equal(qwen35b.origin, 'maintained');
  assert.deepEqual(qwen35b.variant.rates, { input: 0.06, cachedInput: null, output: 0.36 });
});

test('GPT-6.3 Astra keeps exact context and cache rates without inheriting Ultrafast', () => {
  const a = apiPriceReference(data, 'gpt-6.3-astra', '2026-12-11')!;
  assert.deepEqual(a.variant.rates, { input: 8, cachedInput: .4, output: 40, cacheWrite: 10 });
  assert.equal(a.variant.context?.max, 272000);
  assert.ok(Math.abs(a.blended! - .838) < 1e-10);
  assert.deepEqual(new Set(a.variants.map(v => v.serviceTier)), new Set(['standard', 'fast', 'batch']));
  const long = a.variants.find(v => v.id === 'standard-long-12h')!;
  assert.equal(long.context?.min, 272001);
  assert.deepEqual(long.rates, { input: 16, cachedInput: .8, output: 60, cacheWrite: 40 });
});

test('Solar Mini 4.5 switches rates at the UTC launch discount boundary', async () => {
  const { unpackData } = await import('./loadData');
  for (const [date, input] of [['2026-12-15', .01], ['2026-12-16', .05]] as const) {
    const point = unpackData(data, date).points.filter(p => p.model === 'solar-mini-4.5' && p.price_origin === 'maintained-api');
    assert.equal(point.length, 1);
    assert.equal(point[0].list_price?.input, input);
    assert.equal(apiPriceReference(data, 'solar-mini-4.5', date)?.prices.input, input);
  }
});

test("Ling direct prices and the expired promotion label follow the Chinese billing date", async () => {
  const { apiPriceDay } = await import("./priceValidity.mjs");
  const before = apiPriceDay("ling-3.1-flash", new Date("2026-12-31T15:59:59Z"));
  const after = apiPriceDay("ling-3.1-flash", new Date("2026-12-31T16:00:00Z"));
  assert.equal(before, "2026-12-31");
  assert.equal(after, "2027-01-01");
  const render = (date: string) => renderToStaticMarkup(
    <ApiPriceDetails lang="zh" reference={apiPriceReference(data, "ling-3.1-flash", date)} />,
  );
  assert.doesNotMatch(render(before), /已过期费率/);
  assert.match(render(after), /已过期费率 · 2026-12-31/);
  assert.equal(apiPriceReference(data, "ling-3.1-flash", after)!.variant.id, "list");
  assert.deepEqual(apiPriceReference(data, "ling-3.3-flash")!.prices, { currency: "CNY", input: 2.2, cached: 0.22, output: 8.8 });
  assert.ok(data.configurations.some(c => c.model === "ling-3.3-flash" && c.board.startsWith("aa_intelligence_index")));
});

test("Hy4.1 Flash replaces the TokenHub alias without absorbing Hy4 Flash scores", () => {
  assert.deepEqual(apiPriceReference(data, "hy4.1-flash")!.prices, { currency: "CNY", input: 0.5, cached: 0.02, output: 2 });
  const go = data.points.filter(p => p.id.startsWith("opencode_go") && p.id.endsWith("::hy4-flash"));
  assert.equal(go.length, 3);
  assert.ok(go.every(p => p.model === "hy4.1-flash"));
  assert.ok(data.points.some(p => p.channel === "Command Code" && p.model === "hy4-flash"));
  const olderRuns = new Set(data.configurations.filter(c => c.model === "hy4-flash").map(c => c.configuration_id));
  assert.ok(!data.mappings.some(m => go.some(p => p.id === m.point_id) && olderRuns.has(m.configuration_id)));
});
