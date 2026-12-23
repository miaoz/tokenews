import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COMPARISON_PAIRS, comparisonPath, publishedPair, buildComparisons, compareTokenCosts, compareModels, comparisonModel, readPair, searchModels } from "./comparisons";
import { comparePagePath, customComparePath } from "./pageLinks";
import type { Point, SiteData } from "./types";

const data: SiteData = JSON.parse(readFileSync(new URL("../public/data/site.json", import.meta.url), "utf8"));
const point = (overrides: Partial<Point> = {}): Point => ({
  ...data.points[0], id: "plan::a", plan_id: "plan", channel: "Provider", model: "a",
  billing: "subscription", price_usd: 20, real_usd_per_mtok: 1, monthly_tokens: 20_000_000,
  workload: "standard", unmetered: false, ...overrides,
});
const benchmarks = (model: string) => ["board-1", "board-2", "board-3"].map((board, i) => ({
  board, best: { ...data.configurations[0], board, model, score: model === "a" ? 10 + i : 12 - i },
}));
const models = (aa = [point()], bb = [point({ id: "plan::b", model: "b", real_usd_per_mtok: 2 })]) => new Map([
  ["a", { id: "a", points: aa, benchmarks: benchmarks("a") }],
  ["b", { id: "b", points: bb, benchmarks: benchmarks("b") }],
]);
const pair: readonly (readonly [string, string])[] = [["a", "b"]];

test("Comparison URLs are stable for all naming orders and languages", () => {
  for (const lang of ["en", "zh", "ja"] as const) {
    const path = comparePagePath("gpt-6-astra", "claude-opus-5.5", lang);
    assert.equal(path, comparePagePath("claude-opus-5.5", "gpt-6-astra", lang));
    assert.equal(path, `${lang === "en" ? "" : `/${lang}`}/compare/claude-opus-5-5-vs-gpt-6-astra/`);
  }
});

test("Published links round-trip in all languages and preserve column order without duplicating pages", () => {
  for (const [a, b] of COMPARISON_PAIRS) for (const lang of ["en", "zh", "ja"] as const) {
    const path = comparePagePath(a, b, lang);
    assert.equal(comparisonPath(lang, a, b), path);
    assert.equal(comparisonPath(lang, b, a), path + "#swap");
    assert.deepEqual(publishedPair(path, lang, ""), [a, b]);
    assert.deepEqual(publishedPair(path, lang, "#plans"), [a, b]);
    assert.deepEqual(publishedPair(path, lang, "#swap"), [b, a]);
    assert.deepEqual(readPair("?a=" + b + "&b=" + a, data.models!), [b, a]);
  }
});

test("New, incomplete and disjoint selections stay on the free-form tool", () => {
  assert.deepEqual(readPair("", data.models!), ["", ""]);
  assert.equal(comparisonPath("zh", "", ""), "/zh/compare/");
  assert.equal(comparisonPath("ja", "", "glm-5.4"), "/ja/compare/?b=glm-5.4");
  assert.equal(comparisonPath("en", "crux-alpha", "apertus-8b-instruct"), "/compare/?a=crux-alpha&b=apertus-8b-instruct");
  assert.equal(publishedPair("/compare/", "en", ""), undefined);
});

test("Matching normalized workloads yield symmetric price ratios and real ties", () => {
  const a = point();
  const b = point({ real_usd_per_mtok: 2 });
  assert.deepEqual(compareTokenCosts(a, b), { side: "a", ratio: 2, reason: "comparable" });
  assert.deepEqual(compareTokenCosts(b, a), { side: "b", ratio: 2, reason: "comparable" });
  assert.deepEqual(compareTokenCosts(a, a), { side: null, ratio: 1, reason: "comparable" });
  assert.equal(compareTokenCosts(a, point({ real_usd_per_mtok: 1.001 })).side, "a", "a small real difference must not be called equal");
});

test("Raw totals and mismatched normalized workloads never produce cost winners", () => {
  for (const workload of ["measured", "", undefined, "future-workload"]) {
    assert.deepEqual(compareTokenCosts(point({ workload }), point({ workload, real_usd_per_mtok: 2 })),
      { side: null, ratio: null, reason: "raw" });
  }
  assert.deepEqual(compareTokenCosts(point({ workload: "anthropic" }), point()),
    { side: null, ratio: null, reason: "workload" });
  assert.deepEqual(compareTokenCosts(point({ workload: "cacheWrite" }), point({ workload: "cacheWrite", real_usd_per_mtok: 2 })),
    { side: "a", ratio: 2, reason: "comparable" });
  assert.deepEqual(compareTokenCosts(point({ workload: "cacheWrite" }), point()),
    { side: null, ratio: null, reason: "workload" });
});

test("Unmetered and invalid prices do not become free or infinite-ratio wins", () => {
  const unlimited = point({ unmetered: true, real_usd_per_mtok: 0, monthly_tokens: null });
  assert.deepEqual(compareTokenCosts(unlimited, point()), { side: null, ratio: null, reason: "unmetered" });
  assert.equal(compareTokenCosts(unlimited, unlimited).side, null);
  for (const cost of [0, -1, NaN, Infinity]) {
    assert.deepEqual(compareTokenCosts(point({ real_usd_per_mtok: cost }), point()),
      { side: null, ratio: null, reason: "invalid" });
  }
});

test("Shared raw records stay visible but cannot inflate the lower-cost count or denominator", () => {
  const aa = [point(), point({ id: "raw::a", plan_id: "raw", workload: "measured", real_usd_per_mtok: 0.01 })];
  const bb = [point({ id: "plan::b", model: "b", real_usd_per_mtok: 2 }),
    point({ id: "raw::b", plan_id: "raw", model: "b", workload: "measured", real_usd_per_mtok: 3 })];
  const [c] = buildComparisons(models(aa, bb), pair);
  assert.equal(c.plans.length, 2);
  assert.equal(c.comparablePlans.length, 1);
  assert.deepEqual(c.plansWon, { a: 1, b: 0 });
  assert.deepEqual(c.boardsWon, { a: 1, b: 1 });
  assert.equal(c.boards[1].win.side, null, "a tied board is not a win for either model");
});

test("Metered APIs do not masquerade as monthly shared subscriptions", () => {
  const aa = [point(), point({ id: "api::a", plan_id: "api", billing: "metered", price_usd: null })];
  const bb = [point({ id: "plan::b", model: "b" }), point({ id: "api::b", model: "b", plan_id: "api", billing: "metered", price_usd: null })];
  assert.equal(buildComparisons(models(aa, bb), pair)[0].plans.length, 1);
  assert.throws(() => buildComparisons(models([aa[1]], [bb[1]]), pair), /1 comparable subscription/);
});

test("Unsupported pairs, duplicate orders and inconsistent plan fees stop publication", () => {
  assert.throws(() => buildComparisons(models(), [["a", "missing"]]), /not in the dataset/);
  assert.throws(() => buildComparisons(models(), [["a", "a"]]), /self comparison/);
  assert.throws(() => buildComparisons(models(), [["a", "b"], ["b", "a"]]), /Duplicate/);
  const sparse = models();
  sparse.get("b")!.benchmarks.pop();
  assert.throws(() => buildComparisons(sparse, pair), /3 common leaderboards/);
  assert.throws(() => buildComparisons(models([point({ workload: "measured" })]), pair), /1 comparable subscription/);
  assert.throws(() => buildComparisons(models(undefined, [point({ model: "b", price_usd: 40 })]), pair), /inconsistent provider or monthly fees/);
});

test("Curated comparisons include latest GPT-6.2, Gemini 4, Kimi, Qwen4, Hy4 and Inkling pairs", () => {
  const keys = new Set(COMPARISON_PAIRS.map((p) => [...p].sort().join(" ")));
  for (const [a, b] of [
    ["gpt-6.2-astra", "gemini-4-neon"],
    ["gpt-6.2-astra", "gpt-6.2-sol"],
    ["gemini-4-carbon", "gemini-4-neon"],
    ["gemini-4-neon", "gemini-4-hydrogen"],
    ["kimi-k3.1-pro", "qwen4-max"],
    ["qwen4-max", "hy4"],
    ["inkling-2-mini", "deepseek-v4.1-flash-1214"],
    ["gpt-6.3-astra", "gpt-6.2-astra"],
    ["deepseek-v4.1-flash-1214", "deepseek-v4.1-flash-1017"],
  ]) {
    assert.ok(keys.has([a, b].sort().join(" ")), `missing comparison ${a} vs ${b}`);
  }
});

test("Equivalent upstream and reviewed estimate plan IDs pair on matching fee, channel and workload", () => {
  const aa = [point({ id: "google_ai_pro_us::a", plan_id: "google_ai_pro_us", channel: "Google", price_usd: 19.99, workload: "gemini", real_usd_per_mtok: 0.0289 })];
  const bb = [point({ id: "estimate:google-ai-pro:b", plan_id: "google_ai_pro_estimate", channel: "Google", model: "b", price_usd: 19.99, workload: "gemini", real_usd_per_mtok: 0.01445, quota_is_estimated: true })];
  const [c] = buildComparisons(models(aa, bb), pair);
  assert.equal(c.plans.length, 1);
  assert.equal(c.comparablePlans.length, 1);
  assert.equal(c.plans[0].win.side, "b");
  assert.ok(Math.abs(c.plans[0].win.ratio! - 2) < 1e-12);
  const badFee = [point({ id: "estimate:google-ai-pro:b", plan_id: "google_ai_pro_estimate", channel: "Google", model: "b", price_usd: 20, workload: "gemini" })];
  assert.throws(() => buildComparisons(models(aa, badFee), pair), /inconsistent provider or monthly fees/);
});

test("Interactive comparisons accept disjoint coverage and skip conflicting fees", () => {
  const sparse = models(undefined, [point({ model: "b", price_usd: 30 })]);
  const a = sparse.get("a")!, b = sparse.get("b")!;
  b.benchmarks = b.benchmarks.slice(1);
  const result = compareModels(a, b);
  assert.equal(result.plans.length, 0);
  assert.equal(result.boards.length, 2);
  assert.equal(result.boardsWon.a, 1);
  assert.equal(result.boardsWon.b, 0);
  assert.throws(() => compareModels(a, a), /itself/);
  const empty = compareModels(a, { ...b, points: [], benchmarks: [] });
  assert.deepEqual(empty.plans, []);
  assert.deepEqual(empty.boards, []);
});

test("Interactive pairs preserve order, reject unknown and duplicate IDs, and search the full catalog", () => {
  const catalog = data.models!;
  const id = "kimi-k3.2-flash", other = "gpt-6.3-astra";
  for (const lang of ["en", "zh", "ja"] as const) {
    const url = new URL(customComparePath(lang, id, other), "https://tokenews.xyz");
    assert.deepEqual(readPair(url.search, catalog), [id, other]);
  }
  assert.deepEqual(readPair("?a=" + id + "&b=" + id, catalog), [id, ""]);
  assert.deepEqual(readPair("?a=unknown&b=" + id, catalog), ["", id]);
  assert.equal(searchModels(catalog, "KIMI K32 Flash", other)[0].id, id);
  assert.equal(searchModels(catalog, "openai astra", other).some(m => m.id === other), false);
  assert.ok(searchModels(catalog, "OpenAI", id).some(m => m.id === other));
  assert.equal(searchModels(catalog, "", other).length, catalog.length - 1);
});

test("Current scores survive missing prices, retain flags and never mix board versions", () => {
  const model = data.models![0];
  const base = { ...data.configurations[0], model: model.id, board: "current" };
  const best = { ...base, score: 2, score_is_preliminary: true, fallback_enabled: true };
  const site = { ...data, boards: { current: data.boards[base.board], archive: data.boards[base.board] }, points: [], currentBoards: ["current"],
    configurations: [{ ...base, score: 1 }, best, { ...base, board: "archive", score: 3 }] };
  const unpriced = comparisonModel(site, model);
  assert.deepEqual(unpriced.points, []);
  assert.deepEqual(unpriced.benchmarks, [{ board: "current", best }]);
  assert.equal(unpriced.archived[0].best.score, 3);
});
