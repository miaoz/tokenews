import { comparePagePath, customComparePath } from "./pageLinks";
import type { Configuration, Lang, Point, SiteData } from "./types";

// Curated comparisons only. A data sync must still leave each pair with a
// comparable subscription and three shared leaderboard snapshots.
export const COMPARISON_PAIRS: readonly (readonly [string, string])[] = [
  ["claude-opus-5.6", "claude-sonnet-5.6"],
  ["claude-opus-5.6", "gpt-6.3-astra"],
  ["claude-sonnet-5.6", "gpt-6.3-astra"],
  ["claude-opus-5.6", "gemini-4-neon"],
  ["claude-sonnet-5.6", "gemini-helium"],
  ["claude-opus-5.6", "claude-fable-5.2"],
  ["subq-savant-1.5", "mistral-5-flash"],
  ["gemini-helium", "gemini-4-hydrogen"],
  ["gemini-helium", "gemini-4-neon"],
  ["gemini-helium", "gpt-6.3-astra"],
  ["gemini-helium", "mistral-5-flash"],
  ["mistral-5-flash", "mistral-5-nano"],
  ["gpt-6.3-astra", "gpt-6.2-astra"],
  ["gpt-6.3-astra", "claude-fable-5.2"],
  ["gpt-6.3-astra", "claude-opus-5.5"],
  ["gpt-6.3-astra", "deepseek-v4.1-flash-1214"],
  ["deepseek-v4.1-flash-1214", "deepseek-v4.1-flash-1017"],
  ["deepseek-v4.1-flash-1214", "glm-5.4"],
  ["deepseek-v4.1-flash-1214", "minimax-m4"],
  ["deepseek-v4.1-flash-1214", "kimi-k3.1-pro"],
  ["gpt-6.3-astra", "gpt-6.2-sol"],
  ["gpt-6.3-astra", "gemini-4-neon"],
  ["gpt-6.2-astra", "gemini-4-neon"],
  ["gpt-6.2-astra", "gpt-6.2-sol"],
  ["gpt-6.2-sol", "gemini-4-neon"],
  ["gemini-4-carbon", "gemini-4-neon"],
  ["gemini-4-carbon", "gemini-4-hydrogen"],
  ["gemini-4-neon", "gemini-4-hydrogen"],
  ["gemini-4-neon", "gemini-4-argon"],
  ["gpt-6.2-astra", "gpt-6.1-terra"],
  ["gpt-6.2-sol", "gpt-6.1-sol"],
  ["gpt-6.2-astra", "muse-wonder"],
  ["gemini-4-neon", "muse-wonder"],
  ["gpt-6.2-astra", "kimi-k3.1-pro"],
  ["gpt-6.2-astra", "qwen4-max"],
  ["gpt-6.2-sol", "kimi-k3.1-pro"],
  ["gpt-6.2-sol", "qwen4-max"],
  ["gemini-4-neon", "kimi-k3.1-pro"],
  ["gemini-4-neon", "qwen4-max"],
  ["gemini-4-neon", "glm-5.3"],
  ["kimi-k3.1-pro", "qwen4-max"],
  ["kimi-k3.1-pro", "glm-5.3"],
  ["kimi-k3.1-pro", "kimi-k3"],
  ["kimi-k3.1-pro", "deepseek-v4.1-flash-1017"],
  ["kimi-k3.1-pro", "muse-wonder"],
  ["qwen4-max", "glm-5.3"],
  ["qwen4-max", "deepseek-v4.1-flash-1214"],
  ["qwen4-max", "hy4"],
  ["deepseek-v4.1-flash-1017", "glm-5.3"],
  ["deepseek-v4.1-flash-1017", "minimax-m3.1-flash"],
  ["minimax-m3.1-flash", "glm-5.3"],
  ["minimax-m3.1-flash", "mimo-v2.6-flash"],
  ["hy4", "glm-5.3"],
  ["mimo-v2.6-pro", "glm-5.3"],
  ["inkling-2-mini", "deepseek-v4.1-flash-1214"],
  ["claude-opus-5.5", "gpt-6-astra"],
  ["claude-opus-5.5", "claude-sonnet-5.5"],
  ["claude-opus-5.5", "claude-opus-5"],
  ["gpt-6-astra", "gpt-5.6-sol"],
  ["gpt-6-astra", "grok-4.7"],
  ["grok-4.7", "grok-4.6"],
  ["claude-sonnet-5.5", "glm-5.3"],
  ["kimi-k3", "glm-5.3"],
  ["kimi-k3", "deepseek-v4.1-flash"],
  ["glm-5.3", "deepseek-v4.1-flash"],
  ["glm-5.3", "minimax-m3"],
  ["deepseek-v4-pro", "qwen3.8-max"],
  ["glm-5.3", "glm-5.3-flash"],
  ["kimi-k3", "kimi-k2.7-code"],
  ["glm-5.4", "glm-5.3"],
  ["glm-5.4", "kimi-k3.1-pro"],
  ["glm-5.4", "qwen4-max"],
  ["glm-5.4", "deepseek-v4.1-flash-1017"],
  ["glm-5.4", "ergo-1.0"],
  ["ergo-1.0", "kimi-k3.1-pro"],
  ["ergo-1.0", "qwen4-max"],
];

type Side = "a" | "b";
export type PriceComparison = {
  side: Side | null;
  /** Higher price divided by lower price, independent of naming order. */
  ratio: number | null;
  reason: "comparable" | "unmetered" | "workload" | "raw" | "invalid";
};
const NORMALIZED_WORKLOADS = new Set(["standard", "anthropic", "lowCache", "gemini", "geminiHelium", "cacheWrite"]);

/** Compare recorded token costs only when both use the same known workload.
 * Two `measured` records may describe different token mixes, even on one plan.
 * Unmetered access has no token denominator, so never yields a price ratio.
 */
export function compareTokenCosts(a: Point, b: Point): PriceComparison {
  const skip = (reason: PriceComparison["reason"]): PriceComparison => ({ side: null, ratio: null, reason });
  if (a.unmetered || b.unmetered) return skip("unmetered");
  if (![a.real_usd_per_mtok, b.real_usd_per_mtok].every((p) => Number.isFinite(p) && p > 0))
    return skip("invalid");
  if (!NORMALIZED_WORKLOADS.has(a.workload ?? "") || !NORMALIZED_WORKLOADS.has(b.workload ?? ""))
    return skip("raw");
  if (a.workload !== b.workload) return skip("workload");
  const ratio = a.real_usd_per_mtok / b.real_usd_per_mtok;
  // Ignore only floating-point noise from the source's rounded calculations.
  if (Math.abs(ratio - 1) <= 1e-6) return { side: null, ratio: 1, reason: "comparable" };
  return { side: ratio > 1 ? "b" : "a", ratio: ratio > 1 ? ratio : 1 / ratio, reason: "comparable" };
}

interface ComparisonModel {
  id: string;
  points: Point[];
  benchmarks: { board: string; best: Configuration }[];
}

const COMPARABLE_PLAN_ALIASES: Record<string, string> = {
  google_ai_pro_estimate: "google_ai_pro_us",
  google_ai_ultra_5x_estimate: "google_ai_ultra_5x_us",
  google_ai_ultra_20x_estimate: "google_ai_ultra_20x_us",
  chatgpt_plus_estimate: "chatgpt_plus",
  chatgpt_pro_10x_estimate: "chatgpt_pro_10x",
  chatgpt_pro_20x_estimate: "chatgpt_pro_20x",
  claude_max_estimate: "claude_max_5x",
  claude_ultra_estimate: "claude_max_20x",
};
export const sharedPlanKey = (p: Point) => COMPARABLE_PLAN_ALIASES[p.plan_id] ?? p.plan_id;

/** Works with the static generator's model aggregates without copying data or
 * mixing leaderboard versions. Throws before publication if a pair gets thin.
 */
export function buildComparisons<T extends ComparisonModel>(
  models: ReadonlyMap<string, T>,
  pairs: readonly (readonly [string, string])[] = COMPARISON_PAIRS,
) {
  const seen = new Set<string>();
  return pairs.map(([ida, idb]) => {
    const key = [ida, idb].sort().join(" ");
    if (ida === idb || seen.has(key)) throw new Error(`Duplicate or self comparison: ${ida} vs ${idb}`);
    seen.add(key);
    const a = models.get(ida);
    const b = models.get(idb);
    if (!a || !b) throw new Error(`Comparison names a model not in the dataset: ${!a ? ida : idb}`);

    const result = compareModels(a, b, true);
    const { comparablePlans, boards } = result;
    if (comparablePlans.length < 1 || boards.length < 3)
      throw new Error(`Comparison ${ida} vs ${idb} needs at least 1 comparable subscription and 3 common leaderboards; found ${comparablePlans.length} and ${boards.length}`);
    return result;
  });
}

/** User-selected pairs can have no overlap. Only the publishing gate rejects inconsistent fees. */
export function compareModels<T extends ComparisonModel>(a: T, b: T, strict = false) {
  if (a.id === b.id) throw new Error("Cannot compare a model to itself");
  const subscriptions = (m: T) => m.points.filter((p) => p.billing === "subscription");
  const aa = subscriptions(a);
  const bb = subscriptions(b);
  const cheapest = (ps: Point[]) => ps.slice().sort((x, y) => x.real_usd_per_mtok - y.real_usd_per_mtok || x.id.localeCompare(y.id))[0];
  const plans = [...new Set(aa.map(sharedPlanKey))]
    .filter((id) => bb.some((p) => sharedPlanKey(p) === id))
    .flatMap((id) => {
      const pa = cheapest(aa.filter((p) => sharedPlanKey(p) === id));
      const pb = cheapest(bb.filter((p) => sharedPlanKey(p) === id));
      if (pa.channel !== pb.channel || pa.price_usd == null || pb.price_usd == null ||
        !Number.isFinite(pa.price_usd) || pa.price_usd < 0 || pa.price_usd !== pb.price_usd) {
        if (!strict) return [];
        throw new Error(`Shared plan ${id} has inconsistent provider or monthly fees`);
      }
      return [{ a: pa, b: pb, win: compareTokenCosts(pa, pb) }];
    })
    .sort((x, y) => x.a.price_usd! - y.a.price_usd! || sharedPlanKey(x.a).localeCompare(sharedPlanKey(y.a)));
  const boards = a.benchmarks.flatMap((x) => {
    const y = b.benchmarks.find((z) => z.board === x.board);
    if (!y) return [];
    if (![x.best.score, y.best.score].every(Number.isFinite)) throw new Error(`Invalid score on ${x.board}`);
    return [{
      board: x.board, a: x, b: y,
      win: { side: x.best.score === y.best.score ? null : x.best.score > y.best.score ? "a" as const : "b" as const, diff: Math.abs(x.best.score - y.best.score) },
    }];
  });
  const comparablePlans = plans.filter((p) => p.win.reason === "comparable");
  const count = (rows: { win: { side: Side | null } }[], side: Side) => rows.filter((r) => r.win.side === side).length;
  return {
    a, b, plans, boards, comparablePlans,
    plansWon: { a: count(comparablePlans, "a"), b: count(comparablePlans, "b") },
    boardsWon: { a: count(boards, "a"), b: count(boards, "b") },
  };
}

export type CatalogModel = NonNullable<SiteData["models"]>[number];

export function comparisonModel(data: SiteData, model: CatalogModel) {
  const points = data.points.filter(p => p.model === model.id);
  const best = new Map<string, Configuration>();
  for (const run of data.configurations) {
    if (run.model !== model.id || !Number.isFinite(run.score)) continue;
    if (run.score > (best.get(run.board)?.score ?? -Infinity)) best.set(run.board, run);
  }
  const current = data.currentBoards ?? Object.keys(data.boards);
  const select = (ids: string[]) => ids.flatMap(board =>
    best.has(board) ? [{ board, best: best.get(board)! }] : []);
  return {
    ...model, points, benchmarks: select(current),
    archived: select(Object.keys(data.boards).filter(id => !current.includes(id))),
  };
}

export type Pair = [string, string];

// The path is independent of column order. A fragment retains a reader's
// preferred order without creating a second indexable document.
export function comparisonPath(lang: Lang, a: string, b: string): string {
  const pair = COMPARISON_PAIRS.find(([x, y]) => (a === x && b === y) || (a === y && b === x));
  if (!pair) return customComparePath(lang, a, b);
  return comparePagePath(a, b, lang) + (a === pair[0] ? "" : "#swap");
}

export function publishedPair(path: string, lang: Lang, hash: string): Pair | undefined {
  const pair = COMPARISON_PAIRS.find(([a, b]) => comparePagePath(a, b, lang) === path);
  if (pair) return hash === "#swap" ? [pair[1], pair[0]] : [pair[0], pair[1]];
}

export function readPair(search: string, catalog: CatalogModel[]): Pair {
  const params = new URLSearchParams(search);
  const valid = (id: string | null) => id && catalog.some(m => m.id === id) ? id : "";
  const a = valid(params.get("a"));
  const b = valid(params.get("b"));
  return [a, b === a ? "" : b];
}

const normalize = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
export function searchModels(catalog: CatalogModel[], query: string, exclude: string) {
  const terms = query.trim().split(/\s+/).map(normalize);
  return catalog.filter(m => {
    const text = normalize([m.name, m.id, m.maker].join(" "));
    return m.id !== exclude && terms.every(term => text.includes(term));
  });
}
