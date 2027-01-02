import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { defaultState, groups, rowsFor, pareto, referenceTags } from "./domain";
import { missingReason, unplottedRows, unplottedSearch } from "./chartCoverage";
import LeaderboardCoverage from "./LeaderboardCoverage";
import type { SiteData } from "./types";
import { unpackData } from "./loadData";

const data: SiteData = unpackData(JSON.parse(readFileSync(new URL("../public/data/site.json", import.meta.url), "utf8")));
const state = defaultState();

test("Carbon and Fable are plotted; Fable keeps explicit estimate and default-fallback qualifications", () => {
  const rows = rowsFor(data, state);
  const models = new Set(groups(rows).flatMap(g => g.rows.map(r => r.point.model)));
  assert.ok(models.has("gemini-4-carbon"));
  assert.ok(models.has("claude-fable-5.2"));
  assert.deepEqual(unplottedSearch(data, { ...state, find: "carbon" }, rows), []);
  assert.deepEqual(unplottedSearch(data, { ...state, find: "Fable 5.2" }, rows), []);
  const fable = rows.filter(r=>r.point.model==='claude-fable-5.2');
  const fableSubs = fable.filter(r=>r.point.billing==='subscription');
  assert.equal(fableSubs.length,18);
  assert.deepEqual(fableSubs.filter(r=>r.point.channel==='Command Code').map(r=>r.point.plan_id).sort(),
    ['command_code_max_10','command_code_max_20']);
  assert.ok(fableSubs.some(r=>r.point.channel==='GitHub Copilot'));
  assert.ok(fableSubs.some(r=>r.point.channel==='DevPass'));
  assert.ok(fableSubs.some(r=>r.point.channel==='Kilo'));
  const factory = fableSubs.filter(r=>r.point.channel==="Factory");
  assert.equal(factory.length,3);
  assert.ok(factory.every(r=>r.point.quota_is_estimated && r.point.confidence==="low"));
  assert.ok(fable.some(r=>r.point.id==='anthropic_fable52_api::claude-fable-5.2'));
  assert.ok(fableSubs.some(r=>r.point.id==='devin_max::claude-fable-5.2' && !r.point.quota_is_estimated));
  const claudeSubs = fableSubs.filter(r=>r.point.channel==='Anthropic');
  assert.equal(claudeSubs.length,2);
  assert.ok(claudeSubs.every(r=>r.point.plan_id!=='claude_pro'&&r.point.quota_is_estimated));
  assert.ok(fable.every(r=>r.mapping?.fallback_enabled));
  // Fable remains plotted when a cheaper, higher-scoring model displaces it.
  const plotted=groups(rows), frontier=pareto(plotted);
  for (const model of ["claude-fable-5.2", "claude-opus-5.6"]) {
    const candidates=plotted.filter(g=>g.rows.some(r=>r.point.model===model));
    assert.ok(candidates.length);
    for (const g of candidates) {
      const dominated=plotted.some(other=>other.price<=g.price && other.score>=g.score &&
        (other.price<g.price || other.score>g.score));
      assert.equal(frontier.includes(g), !dominated);
    }
  }
  assert.ok(referenceTags(fable,'en').some(t=>/use unknown/.test(t)));
  assert.match(missingReason("multi-model-fallback", "en"), /Run used/);
});

test("Search distinguishes a filtered model from missing price or score evidence", () => {
  const filtered = { ...state, channels: ["Anthropic"], find: "Carbon" };
  const result = unplottedSearch(data, filtered, rowsFor(data, filtered));
  assert.equal(result[0].reason, "filtered-out");
  const missing = unplottedRows(data, state.board);
  assert.ok(missing.some(r => r.reason === "no-score-evidence"));
  assert.ok(missing.some(r => r.reason === "no-price-evidence"));
  assert.ok(unplottedRows(data, "terminal_bench_v4_1").some(r => r.reason === "router" && r.label.includes("Copilot Fusion") && r.model === null));
  assert.ok(!missing.some(r => r.model === "gemini-4-carbon"));
  assert.ok(!missing.some(r => r.model === "claude-fable-5.2" && r.reason === "no-score-evidence"));
});

test("Unreviewed source identities remain discoverable without inventing model-page links", () => {
  const tbState = { ...state, board: "terminal_bench_v4_1" };
  const edited = structuredClone(data);
  const unknown = {label:"Unreviewed benchmark release",model:null,reason:"identity-review-required",score:15,preliminary:false};
  edited.leaderboardCoverage![tbState.board].excluded.push(unknown);
  const results = unplottedSearch(edited, { ...tbState, find: unknown.label }, rowsFor(edited, tbState));
  assert.ok(results.some(r => r.model === null && r.reason === "identity-review-required"));
  assert.deepEqual(unplottedSearch(data, { ...state, find: "  " }, []), []);
});

test("An expired reference with no active successor is explained as missing price, not missing score", () => {
  const expired = { ...data, points: data.points.filter(p => p.model !== "gemini-4-carbon"), mappings: data.mappings.filter(m => !data.points.some(p => p.id === m.point_id && p.model === "gemini-4-carbon")) };
  assert.equal(unplottedSearch(expired, { ...state, find: "Carbon" }, rowsFor(expired, state))[0].reason, "no-price-evidence");
});

test("Coverage shows actual remaining gaps and precise refresh failures in all languages", () => {
  const edited = structuredClone(data);
  const reviewBoard = "terminal_bench_v4_1";
  edited.leaderboardCoverage![reviewBoard].excluded.unshift({label:"Unreviewed release",model:null,reason:"identity-review-required",score:45,preliminary:false});
  edited.leaderboardRefresh = { [reviewBoard]: { status: "retained-previous", attemptedAt: "2026-11-13", checkedAt: "2026-11-04", error: "Methodology review required: terminal_bench_4 4.1" } };
  for (const lang of ["en", "zh", "ja"] as const) {
    const html = renderToStaticMarkup(<LeaderboardCoverage data={edited} board={reviewBoard} lang={lang} />);
    assert.match(html, /Methodology review required: terminal_bench_4 4.1/);
    assert.doesNotMatch(html, /claude-fable-5-2/);
    assert.match(html, /type="search"/);
    assert.match(html, lang === "en" ? /identity needs review/ : lang === "ja" ? /出典モデルの識別確認待ちです/ : /身份待审核/);
  }
});


test("all nine current boards distinguish published Fable, Carbon and Hydrogen scores from source absences", () => {
  const expected: Record<string, [boolean,boolean,boolean]> = {
    aa_intelligence_index_v5_1_1:[true,true,true], terminal_bench_v4_1:[true,true,true],
    aa_terminal_bench_v4_1:[true,true,true], arena_code_current:[true,true,true],
    arena_agent_mode_current:[true,true,true], aa_coding_agent_index_v2_1:[false,true,true],
    open_design_arena_current:[false,false,false], vals_vibe_code_v1_1_1:[true,true,true],
    vals_programbench_v1:[true,false,false],
  };
  assert.deepEqual(new Set(data.currentBoards),new Set(Object.keys(expected)));
  for(const [board, present] of Object.entries(expected)) {
    const rows=rowsFor(data,{...state,board});
    for(const [i,model] of ['claude-fable-5.2','gemini-4-carbon','gemini-4-hydrogen'].entries()) {
      assert.equal(rows.some(r=>r.point.model===model && r.mapping),present[i],`${board}: ${model}`);
      if(!present[i]) {
        const reason=board==='aa_coding_agent_index_v2_1'&&model==='claude-fable-5.2'?'multi-model-fallback':'no-score-evidence';
        assert.ok(unplottedRows(data,board).some(r=>r.model===model&&r.reason===reason),`${board}: ${model}: ${reason}`);
      }
    }
  }
  assert.equal(Math.max(...data.configurations.filter(c=>c.board==='terminal_bench_v4_1'&&c.model==='claude-fable-5.2').map(c=>c.score)),65.76);
  const maxArenaFable = Math.max(...data.configurations.filter(c=>c.board==='arena_code_current'&&c.model==='claude-fable-5.2').map(c=>c.score));
  assert.ok(maxArenaFable >= 1800);
  assert.ok(data.boards.arena_code_current.snapshot >= '2026-11-22');
  const codeRows = rowsFor(data, { ...state, board: 'arena_code_current' });
  assert.ok(codeRows.some(r => r.point.model === 'hy4' && r.mapping));
  assert.ok(codeRows.some(r => r.point.model === 'inkling-2-mini' && r.mapping));
});

test("HF Arena provenance and synthetic AutoEval / TB regrade provenance stay visible without mixing measures", () => {
  const arena=data.leaderboardCoverage!.arena_code_current;
  assert.ok(arena.observed >= 163);
  assert.equal(arena.retrievalMethod,'official-hf-dataset');
  const withAutoEval=structuredClone(data);
  withAutoEval.leaderboardCoverage!.arena_code_current.excludedSourceRows=[{sourceId:'autoeval-test',label:'Test AutoEval',reason:'unranked-autoeval',score:1668,sourceRank:0,isDay1:true}];
  assert.ok(unplottedRows(withAutoEval,'arena_code_current').some(r=>r.reason==='unranked-autoeval'&&r.score===null));
  for(const lang of ['en','zh','ja'] as const) {
    const hfHtml=renderToStaticMarkup(<LeaderboardCoverage data={data} board="arena_code_current" lang={lang}/>);
    assert.match(hfHtml,lang==='en'?/official LMArena Hugging Face dataset/:lang==='ja'?/公式 LMArena Hugging Face データセット/:/官方 Hugging Face 数据集/);
    const html=renderToStaticMarkup(<LeaderboardCoverage data={withAutoEval} board="arena_code_current" lang={lang}/>);
    assert.match(html,/AutoEval/);
    assert.match(html,lang==='en'?/not mixed into the human-vote/:lang==='ja'?/人手投票リーダーボードには混在させません/:/不混入人工投票榜/);
    const tb=renderToStaticMarkup(<LeaderboardCoverage data={data} board="terminal_bench_v4_1" lang={lang}/>);
    assert.match(tb,lang==='en'?/not evidence of a fresh 4.1 run/:lang==='ja'?/4\.1 での新規実行を示すものではありません/:/逐行来源未披露/);
  }
});

test("GPT-6.3 Astra, GPT-6.2 Astra, GPT-6.2 Sol and Gemini 4 Neon publish reviewed prices and current leaderboard coverage", () => {
  // Independent boards add new models and retire old ones at different times.
  const current = JSON.parse(readFileSync(new URL("../../data/leaderboards/current.json", import.meta.url), "utf8"));
  for (const source of current.sources) {
    const board = source.id;
    const rows = rowsFor(data, { ...state, board });
    for (const model of ["gpt-6.3-astra", "gpt-6.2-astra", "gpt-6.2-sol", "gemini-4-neon"]) {
      const present = source.rows.some((r: { model: string | null; exclusion: string | null }) =>
        r.model === model && (!r.exclusion || r.exclusion === "fallback-enabled"));
      assert.equal(rows.some(r => r.point.model === model && r.mapping), present, `${board}: ${model}`);
    }
  }
  // AA still reports Astra Persistent on Terminal-Bench, but not on Intelligence 5.1.
  const persistent = rowsFor(data, { ...state, board: "aa_terminal_bench_v4_1", effort: ["persistent"] }).filter(r => r.point.model === "gpt-6.3-astra");
  assert.ok(persistent.some(r => r.point.id === "command_code_max_10::gpt-6.3-astra"));
  assert.ok(persistent.some(r => r.point.price_origin === "maintained-api"));
  assert.ok(persistent.every(r => r.mapping?.reasoning_effort === "persistent"));
  assert.ok(data.points.some(p => p.id === "command_code_max_10::gpt-6.2-astra"));
  assert.ok(data.points.some(p => p.id === "command_code_pro::gpt-6.2-sol"));
  assert.ok(data.points.some(p => p.id === "command_code_pro::gemini-4-neon"));
  const proNeon = data.points.find(p => p.id === "google_ai_pro_us::gemini-4-neon");
  assert.ok(proNeon && !proNeon.quota_is_estimated && proNeon.workload === "gemini" && proNeon.confidence === "medium");
  assert.ok(!data.points.some(p => p.id === "estimate:google-ai-pro:gemini-4-neon"), "Pro Neon estimate is retired in favour of upstream measurement");
  assert.ok(!data.points.some(p => p.id === "estimate:google-ai-ultra-5x:gemini-4-neon"), "Ultra 5x Neon estimate is retired in favour of upstream measurement");
  assert.ok(!data.points.some(p => p.id === "estimate:google-ai-ultra-20x:gemini-4-neon"), "Ultra 20x Neon estimate is retired in favour of upstream measurement");
  const ultra5xNeon = data.points.find(p => p.id === "google_ai_ultra_5x_us::gemini-4-neon");
  const ultra20xNeon = data.points.find(p => p.id === "google_ai_ultra_20x_us::gemini-4-neon");
  const ultraCarbon = data.points.find(p => p.id === "estimate:google-ai-ultra-20x:gemini-4-carbon");
  assert.ok(ultra5xNeon && !ultra5xNeon.quota_is_estimated && ultra5xNeon.workload === "gemini");
  assert.ok(ultra20xNeon && !ultra20xNeon.quota_is_estimated && ultra20xNeon.workload === "gemini");
  assert.ok(ultraCarbon && ultraCarbon.workload === "gemini");
  assert.ok(!data.points.some(p => p.id === "estimate:google-ai-pro:gemini-4-carbon"), "Carbon is Ultra-only");
  assert.ok(!data.points.some(p => p.id === "estimate:devin-max:gemini-4-carbon"), "Devin Max Carbon estimate is retired in favour of upstream measurement");
  const devinCarbon = data.points.find(p => p.id === "devin_max::gemini-4-carbon");
  assert.ok(devinCarbon && devinCarbon.channel === "Devin" && !devinCarbon.quota_is_estimated && devinCarbon.confidence === "medium" && devinCarbon.workload === "gemini");
  assert.ok(!data.points.some(p => p.id === "estimate:chatgpt-pro-20x:gpt-6.2-astra"), "GPT-6.2 Astra Pro 20x estimate retired in favour of upstream measurement");
  assert.ok(data.points.some(p => p.id === "chatgpt_pro_20x::gpt-6.2-astra" && !p.quota_is_estimated));
  assert.ok(data.points.some(p => p.id === "estimate:chatgpt-plus:gpt-6.2-sol"));
  for (const model of ["qwen4-max", "hy4", "hy4-flash", "inkling-2-mini", "longcat-2.5", "glm-5.4", "minimax-m4", "ergo-1.0", "step-5", "subq-savant-1.4", "grok-5-beta"]) {
    assert.ok(data.points.some(p => p.model === model), `coverage includes ${model}`);
  }
  assert.ok(data.points.some(p => p.channel === "OpenDesign"), "includes OpenDesign channel points");
});

test("Helium and Mistral plans distinguish published credits from Factory projections", () => {
  for (const [model, plans] of [["gemini-helium", 15], ["mistral-5-flash", 5], ["mistral-5-nano", 5]] as const) {
    const points = data.points.filter(p => p.model === model && p.billing === "subscription");
    assert.equal(points.filter(p => p.price_origin === "maintained-plan").length, plans);
    assert.equal(points.some(p => p.plan_id === "command_code_go"), model !== "gemini-helium");
    const factory = points.filter(p => p.channel === "Factory");
    assert.equal(factory.length, 3);
    assert.ok(factory.every(p => p.quota_is_estimated && p.confidence === "low"));
  }
  const heliumSubs = data.points
    .filter(p => p.model === "gemini-helium" && p.billing === "subscription")
    .sort((a, b) => a.real_usd_per_mtok - b.real_usd_per_mtok);
  for (const id of ["google_ai_pro_us::gemini-4-helium", "google_ai_ultra_5x_us::gemini-4-helium", "google_ai_ultra_20x_us::gemini-4-helium"]) {
    const p = heliumSubs.find(x => x.id === id);
    assert.ok(p && p.channel === "Google" && !p.quota_is_estimated && p.workload === "geminiHelium", id);
  }
  assert.ok(!heliumSubs.some(x => x.id.startsWith("estimate:google-ai-")), "Google AI Helium estimates retired in favour of upstream measurements");
  assert.equal(heliumSubs[0].id, "google_ai_ultra_20x_us::gemini-4-helium");
  assert.ok(heliumSubs[0].real_usd_per_mtok < heliumSubs.find(p => p.id === "estimate:droid_max:gemini-helium")!.real_usd_per_mtok);
});

test("December/January quota records separate direct samples, plan proxies, raw usage and official caps",()=>{
  const point=(id:string)=>data.points.find(p=>p.id===id)!;
  const sonnet=point("claude_pro::claude-sonnet-5.5");
  assert.equal(sonnet.data_date_kind,"sample");
  assert.equal(sonnet.monthly_yi?.toFixed(2),"38.26");
  const neon=point("google_ai_pro_us::gemini-4-neon");
  assert.equal(neon.monthly_yi?.toFixed(2),"9.23");
  assert.ok(Math.abs(point("estimate:google-ai-pro:gemini-4-hydrogen").monthly_tokens!-2*neon.monthly_tokens!)<1);
  const astra=data.points.filter(p=>p.model==="gpt-6.3-astra" && p.billing==="subscription" && ["OpenAI","Factory"].includes(p.channel));
  assert.equal(astra.length,9);
  const upstreamAstra=astra.filter(p=>!p.quota_is_estimated);
  const estimatedAstra=astra.filter(p=>p.quota_is_estimated);
  assert.equal(upstreamAstra.length,3);
  assert.equal(estimatedAstra.length,6);
  const plus=point("chatgpt_plus::gpt-6.3-astra");
  assert.equal(plus.workload,"standard");
  assert.equal(plus.confidence,"high");
  assert.equal(point("estimate:droid_plus:gpt-6.3-astra").monthly_tokens,537.5e6);
  const m4Day=point("minimax_m_plan_explore_cn_annual_day::minimax-m4");
  const m4Night=point("minimax_m_plan_explore_cn_annual_night::minimax-m4");
  assert.ok(m4Day && m4Night && !m4Day.quota_is_estimated && !m4Night.quota_is_estimated);
  assert.equal(m4Day.workload,"standard");
  assert.ok(!data.points.some(p=>p.id==="estimate:minimax-m-plan-explore-cn-annual:minimax-m4"),"M4 Explore annual estimate retired in favour of upstream day/night rows");
  assert.ok(!data.points.some(p=>p.plan_id==="kimi_plus_cn" && p.model==="kimi-k3.1-pro-highspeed"));
  for (const [id,credit] of Object.entries({opencode_go:15,opencode_go_plus:60,opencode_go_teams:20})) {
    const step=point(id+"::step-5");
    assert.equal(step.data_date_kind,"official");
    assert.ok(Math.abs(step.monthly_tokens!-credit/.1355*1e6)<1);
  }
});

test("January 2027 updates reflect upstream Kimi measurements, Command Code/Ollama additions, Factory 0.6x and retired Fast endpoints",()=>{
  const point=(id:string)=>data.points.find(p=>p.id===id)!;
  const kimi=point("kimi_allegretto_cn::kimi-k3.2-flash");
  assert.ok(kimi && !kimi.quota_is_estimated && kimi.confidence==="high");
  assert.ok(!data.points.some(p=>p.id==="estimate:kimi_allegretto_cn:kimi-k3.2-flash"));
  assert.ok(point("command_code_pro::kimi-k3.2-flash"));
  assert.ok(point("ollama_pro_credits::kimi-k3.2-flash"));
  for (const seat of ["standard","premium"]) {
    const team=point("estimate:chatgpt-business-"+seat+":gpt-6.3-astra");
    assert.ok(Math.abs(team.monthly_tokens!-105*4/.838*1e6)<1);
  }
  for(const plan of ["opencode_go","opencode_go_plus","opencode_go_teams"]) {
    for(const model of ["kimi-k3.1-pro","glm-5.3"]) {
      assert.ok(!data.points.some(p=>p.id===plan+"::"+model+"-fast"), `${plan}::${model}-fast removed on 2026-12-31`);
    }
  }
  // OpenCode Go doubled SubQ Savant 1.4/1.5 ($60/$240/$65) and lowered Hy4 ($15/$60/$20).
  const savant=point("opencode_go::subq-savant-1.5");
  assert.ok(Math.abs(savant.monthly_tokens!*savant.list_blended_usd_per_mtok!/1e6-60)<1e-6);
  const hy4=point("opencode_go::hy4");
  assert.ok(Math.abs(hy4.monthly_tokens!*hy4.list_blended_usd_per_mtok!/1e6-15)<1e-6);
  // Factory ended the 0.3x promo on 2027-01-01 and restored 0.6x for Gemini 3.8/3.7 Flash.
  assert.ok(!data.points.some(p=>p.id==="droid_max::gemini-3.8-flash"));
  assert.equal(point("estimate:droid_max:gemini-3.8-flash").monthly_tokens,6736e6);
  assert.equal(point("estimate:droid_max:gemini-3.7-flash").monthly_tokens,6736e6);
});

test("Vals comparisons preserve three ProgramBench metrics and measured token counts in every locale",async()=>{
  const {default:TaskResults}=await import("./TaskResults");
  const configs=data.configurations.filter(c=>c.board==="vals_programbench_v1");
  const astra=configs.find(c=>c.model==="gpt-6.3-astra")!;
  assert.equal(astra.reasoning_effort,"max");
  assert.ok(astra.task_metrics?.tokens && astra.task_metrics.almost!=null && astra.task_metrics.strict!=null);
  assert.ok(!data.currentBoards!.some(id=>id.startsWith("deepswe")));
  assert.equal(data.boards.deepswe_1_1.current,false);
  for(const lang of ["zh","en","ja"] as const) {
    const html=renderToStaticMarkup(<TaskResults configs={configs} lang={lang}/>);
    assert.match(html,/GPT-6.3 Astra/);
    assert.match(html,/95%/);
    assert.ok(!html.includes("NaN")&&!html.includes("Infinity"));
    assert.equal((html.match(/<tr>/g)??[]).length,configs.length+1);
  }
});

test("January 2, 2027 subscription expansion covers Copilot, TRAE, GLM V3, Tencent, Vercel, DevPass, Kilo, NanoGPT, Synthetic, Factory audit and first-party annual/global estimates", () => {
  const point = (id: string) => data.points.find(p => p.id === id);
  // New channels present with accurate plan boundaries
  for (const ch of ["GitHub Copilot", "TRAE", "Tencent", "Vercel", "DevPass", "Kilo", "NanoGPT", "Synthetic"]) {
    assert.ok(data.points.some(p => p.channel === ch && p.billing === "subscription"), `missing channel ${ch}`);
  }
  assert.ok(point("github_copilot_pro::claude-sonnet-5.6"));
  assert.ok(!point("github_copilot_pro::claude-opus-5.6"));
  assert.ok(point("github_copilot_pro_plus::gpt-5.4-nano"));
  assert.ok(!point("github_copilot_max::gpt-5.4-nano"));
  assert.ok(point("github_copilot_pro::mai-code-2-flash"));
  assert.ok(data.apiPrices?.models?.["mai-code-2-flash"], "Microsoft Azure PAYG reference present for mai-code-2-flash");
  assert.ok(!data.apiPrices?.models?.["mai-code-2"], "mai-code-2 has no direct Azure PAYG SKU");
  // GLM V3 CN & Global with v3 plan_gen, while V2 legacy remains untouched
  const glm54 = point("glm_coding_pro_cn_new_peak::glm-5.4");
  assert.ok(glm54 && glm54.plan_gen === "v3" && glm54.currency === "CNY" && glm54.original_price === 538);
  assert.ok(data.points.some(p => p.plan_id === "glm_coding_pro_cn_old_peak" && p.plan_gen === "v2"));
  // NanoGPT Pro token-budget semantics (non-dollar pool -> no list blend)
  const nano = point("nanogpt_pro::glm-5.3");
  assert.ok(nano && nano.list_blended_usd_per_mtok === null && Math.abs((nano.monthly_tokens ?? 0) - 240e6 / 0.995) < 1e3);
  // Factory expired 1.6x gpt-5.6-sol archived and replaced by 2x estimate
  assert.ok(!point("droid_max::gpt-5.6-sol"));
  assert.ok(point("estimate:droid_max:gpt-5.6-sol"));
  // First-party annual/global estimates including geminiHelium workload parity
  const gAnnualHelium = point("estimate:google_ai_pro_annual:gemini-helium");
  assert.ok(gAnnualHelium && gAnnualHelium.workload === "geminiHelium" && gAnnualHelium.price_usd === 16.67);
  assert.ok(point("estimate:claude_pro_annual:claude-sonnet-5.6"));
  assert.ok(data.points.some(p => p.plan_id?.startsWith("minimax_m_plan_") && p.plan_id?.includes("global")));
  assert.ok(data.points.some(p => p.plan_id?.startsWith("stepfun_") && p.plan_id?.includes("global")));
  assert.ok(data.points.some(p => p.plan_id?.includes("mimo") && p.plan_id?.includes("annual")));
});
