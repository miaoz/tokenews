import { readFile, writeFile, mkdir, copyFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { buildSiteData } from "../../scripts/lib/build-site-data.mjs";
import { loadCatalog, mergeCatalog } from "../../scripts/lib/model-catalog.mjs";
import { mergeCurrentLeaderboards } from "../../scripts/lib/current-leaderboards.mjs";
import { attachRefreshStatus } from "../../scripts/lib/leaderboard-refresh.mjs";
import { addApiPricePoints, buildApiPointSchedules } from "../../scripts/lib/api-price-points.mjs";
import { mergeSubscriptionEstimates } from "../../scripts/lib/subscription-estimates.mjs";
import { mergeCodingPlans } from "../../scripts/lib/coding-plans.mjs";
import { loadApiPrices, priceCoverage } from "../../scripts/lib/api-prices.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
// The data snapshot synced from upstream (scripts/sync-upstream.mjs).
const repo = path.resolve(root, "../upstream");
const out = path.join(root, "public/data");
const read = async (p) =>
  JSON.parse(await readFile(path.join(repo, p), "utf8"));
const { data: upstreamData, evidenceToCopy } = await buildSiteData({ repo, parseCsv: parse });
const { catalog: models, snapshots } = await loadCatalog(path.resolve(root, ".."));
const current = JSON.parse(await readFile(path.resolve(root, '../data/leaderboards/current.json'), 'utf8'));
const refresh = JSON.parse(await readFile(path.resolve(root, '../data/leaderboards/refresh-status.json'), 'utf8'));
const priceDirectory = path.resolve(root, "../data/api-prices");
const { catalog, files: priceFiles } = await loadApiPrices(priceDirectory);
const apiPointManifest = JSON.parse(await readFile(path.resolve(root, '../data/api-price-points.json'), 'utf8'));
const codingPlans = JSON.parse(await readFile(path.resolve(root, '../data/coding-plans/current.json'), 'utf8'));
const pricedData = mergeCodingPlans(addApiPricePoints(mergeCatalog(upstreamData, models, snapshots, current), catalog, apiPointManifest), codingPlans);
const subscriptionEstimates = JSON.parse(await readFile(path.resolve(root, "../data/subscription-estimates/current.json"), "utf8"));
const data = attachRefreshStatus(mergeCurrentLeaderboards(mergeSubscriptionEstimates(pricedData, subscriptionEstimates), current), refresh);
// Keep adopted points byte-for-byte meaningful: current prices never replace
// the historical list_price / blended reference used to explain a quota.
data.apiPrices = catalog;
// The homepage represents Tokenews' published data. Keep the upstream snapshot,
// build time and monitoring attempts separate from the dates of adopted records.
data.siteUpdatedAt = [
  data.catalogUpdatedAt,
  data.leaderboardUpdatedAt,
  data.apiPrices.updatedAt,
  data.codingPlanUpdatedAt,
  data.subscriptionEstimatesUpdatedAt,
  ...data.codingPlanReviews.map(review => review.checkedAt),
].filter(Boolean).sort().at(-1);
data.apiPointSchedules = buildApiPointSchedules(data, catalog, apiPointManifest);
data.codingPlanWatch = JSON.parse(await readFile(path.resolve(root, '../data/coding-plans/watch-report.json'), 'utf8'));
const coverage = priceCoverage(catalog, data.points, data.models);
await mkdir(path.join(out, "evidence"), { recursive: true });
await rm(path.join(out, "api-prices"), { recursive: true, force: true });
await mkdir(path.join(out, "api-prices"), { recursive: true });
for (const file of priceFiles) await copyFile(path.join(priceDirectory, file), path.join(out, "api-prices", file));
await writeFile(path.join(out, "api-prices.json"), JSON.stringify(catalog));
await writeFile(path.join(out, "api-price-coverage.json"), JSON.stringify(coverage));
await writeFile(path.join(out, "models.json"), JSON.stringify(data.models));
await writeFile(path.join(out, "leaderboard-snapshots.json"), JSON.stringify(snapshots));
await writeFile(path.join(out, "current-leaderboards.json"), JSON.stringify(current));
// Last independently verified DeepSWE snapshot. Keep it separate from the
// upstream historical board, which also includes vendor-reported results.
const priorBoards = JSON.parse(await readFile(path.resolve(root, "../data/leaderboards/history/652be04687f9217e.json"), "utf8"));
const deepArchive = priorBoards.sources.find(s=>s.id==="deepswe_v1_1");
if(deepArchive?.rows.length!==70) throw Error("Missing DeepSWE archive");
await writeFile(path.join(out, "deepswe-v1-1-2026-09-22.json"),JSON.stringify(deepArchive));
await copyFile(path.resolve(root, "../data/leaderboards/individual-refresh-status.json"), path.join(out, "individual-leaderboard-refresh.json"));
await writeFile(path.join(out, "leaderboard-coverage.json"), JSON.stringify(data.leaderboardCoverage));
await writeFile(path.join(out, "leaderboard-refresh.json"), JSON.stringify(refresh));
await copyFile(path.resolve(root, "../data/leaderboards/review-2026-11-13.json"), path.join(out, "leaderboard-review.json"));
await writeFile(path.join(out, "coding-plans.json"), JSON.stringify(codingPlans));
await writeFile(path.join(out, "coding-plan-watch.json"), JSON.stringify(data.codingPlanWatch));
// Keep evidence and reasons downloadable without loading the archive in the explorer.
const watchState = JSON.parse(await readFile(path.resolve(root, "../data/coding-plans/watch-state.json"), "utf8"));
const reviewed = watchState.events.filter(e => e.status !== "pending");
if (watchState.checkedAt !== data.codingPlanWatch.checkedAt ||
    reviewed.length !== data.codingPlanWatch.resolvedCount ||
    reviewed.length + data.codingPlanWatch.pending.length !== watchState.events.length ||
    reviewed.some(e => e.resolution?.id !== e.id || e.resolution.status !== e.status || !e.resolution.reason?.trim()))
  throw Error("Watch report and reviewed event archive disagree");
await writeFile(path.join(out, "coding-plan-reviews.json"), JSON.stringify({
  version: 1, checkedAt: watchState.checkedAt, resolvedCount: reviewed.length,
  events: reviewed.map(({id, channel, sourceId, url, kind, detectedAt, before, after, resolution}) =>
    ({id, channel, sourceId, url, kind, detectedAt, before, after, resolution})),
}));
await writeFile(path.join(out, "superseded-points.json"), JSON.stringify(data.supersededPoints));
for (const file of codingPlans.evidenceFiles) {
  await copyFile(path.resolve(root, '../data/coding-plans', file), path.join(out, 'evidence', `coding-plans-${file}`));
}
await writeFile(path.join(out, "subscription-estimates.json"), JSON.stringify(subscriptionEstimates));
await writeFile(path.join(out, "subscription-coverage.json"), JSON.stringify({
  checkedAt: subscriptionEstimates.checkedAt,
  rows: data.points.filter(p=>p.billing==="subscription").map(p=>({
    id:p.id,channel:p.channel,plan:p.plan,planId:p.plan_id,model:p.model,
    basis:p.data_date_kind,date:p.data_date,anchor:p.data_date_from,
    confidence:p.confidence,monthlyTokens:p.monthly_tokens,workload:p.workload,
    sources:p.evidence
  }))
}));
for (const file of subscriptionEstimates.evidenceFiles) {
  await copyFile(path.resolve(root, "../data/subscription-estimates", file), path.join(out, "evidence", `subscription-estimates-${file}`));
}
await writeFile(path.join(out, "site.json"), JSON.stringify(data));
// The explorer's first download leaves out the long-form notes it only shows in
// the "Behind the number" dialog; they load afterwards from explorer-notes.json.
// Field lists match PointNotes / ConfigurationNotes in src/types.ts.
const POINT_NOTES = ["note", "decision_note", "note_en", "decision_note_en", "note_ja", "decision_note_ja", "evidence"];
const CONFIGURATION_NOTES = ["record_note_zh", "record_note_en", "record_note_ja", "archive", "archive_url"];
const split = (records, key, fields) => {
  const notes = {};
  const core = records.map((record) => {
    const rest = { ...record };
    const picked = {};
    for (const f of fields)
      if (f in rest) {
        picked[f] = rest[f];
        delete rest[f];
      }
    if (Object.keys(picked).length) notes[record[key]] = picked;
    return rest;
  });
  return { core, notes };
};
const points = split(data.points, "id", POINT_NOTES);
const scheduledNotes = split(data.apiPointSchedules.flatMap(s=>s.alternatives.map(a=>a.point)), "id", POINT_NOTES).notes;
Object.assign(points.notes, scheduledNotes);
const configurations = split(data.configurations, "configuration_id", CONFIGURATION_NOTES);
const configBoards = new Map(data.configurations.map(c => [c.configuration_id, c.board]));
const pricedBoards = new Set(data.mappings.map(m => configBoards.get(m.configuration_id)));
const explorerBoards = Object.fromEntries(Object.entries(data.boards).filter(([id]) => data.currentBoards.includes(id)));
if (data.currentBoards.some(id => !pricedBoards.has(id))) throw new Error('A current Pareto board has no price mappings');
const currentConfigIds = new Set(data.configurations.filter(c=>data.currentBoards.includes(c.board)).map(c=>c.configuration_id));
const EXPLORER_OMIT_CONFIG_FIELDS = new Set([
  "source_id",
  "source_created_at",
  "source_updated_at",
  "model_release_date",
  "n_trials",
  "n_successes",
  "score_provenance",
  "source_rank",
  "source_total",
  "source_rank_scope",
]);
const omitFields = (record, fields) => {
  const out = {};
  for (const [k, v] of Object.entries(record)) if (!fields.has(k)) out[k] = v;
  return out;
};
const slimWatch = data.codingPlanWatch
  ? {
      checkedAt: data.codingPlanWatch.checkedAt,
      intervalHours: data.codingPlanWatch.intervalHours,
      failedSources: data.codingPlanWatch.failedSources,
      resolvedCount: data.codingPlanWatch.resolvedCount,
      sources: data.codingPlanWatch.sources.map(({ id, channel, url, status, lastSuccessAt }) => ({
        id,
        channel,
        url,
        status,
        lastSuccessAt,
      })),
      pending: data.codingPlanWatch.pending.map(({ id, channel, url, kind, detectedAt, after }) => ({
        id,
        channel,
        url,
        kind,
        detectedAt,
        ...(after?.label ? { after: { label: after.label } } : {}),
      })),
    }
  : undefined;
const {
  supersededPoints: _archivedPoints,
  codingPlanReviews: _codingPlanReviews,
  subscriptionEstimateArchiveReviews: _subArchiveReviews,
  catalogUpdatedAt: _catalogUpdatedAt,
  leaderboardUpdatedAt: _leaderboardUpdatedAt,
  codingPlanUpdatedAt: _codingPlanUpdatedAt,
  subscriptionEstimatesUpdatedAt: _subEstimatesUpdatedAt,
  ...explorerData
} = data;
// Comparisons use the model's own scores, including separately labelled
// historical runs. They never need the explorer's point-to-score mappings.
await writeFile(path.join(out, "compare.json"), JSON.stringify({
  models: data.models, boards: data.boards, currentBoards: data.currentBoards,
  conventions: data.conventions, apiPrices: data.apiPrices, apiPointSchedules: data.apiPointSchedules,
  points: points.core, configurations: configurations.core.map(c => ({
    ...c, archive_url: configurations.notes[c.configuration_id]?.archive_url,
  })), mappings: [],
}));
await writeFile(
  path.join(out, "explorer.json"),
  JSON.stringify({
    ...explorerData,
    codingPlanWatch: slimWatch,
    boards: explorerBoards,
    points: points.core,
    configurations: configurations.core
      .filter((c) => currentConfigIds.has(c.configuration_id))
      .map((c) => omitFields(c, EXPLORER_OMIT_CONFIG_FIELDS)),
    mappings: data.mappings.filter((m) => currentConfigIds.has(m.configuration_id)),
  }),
);
await writeFile(
  path.join(out, "explorer-notes.json"),
  JSON.stringify({ points: points.notes, configurations: configurations.notes }),
);
for (const f of [
  "data/adopted.csv",
  "derived/points.json",
  "derived/points.csv",
  "derived/benchmark-configurations.json",
  "derived/benchmark-configurations.csv",
  "derived/benchmark-points.json",
  "derived/benchmark-points.csv",
  "data/conventions.json",
]) {
  const destination = path.join(out, path.basename(f));
  if (f.endsWith(".json"))
    await writeFile(destination, JSON.stringify(await read(f)));
  else await copyFile(path.join(repo, f), destination);
}
for (const f of evidenceToCopy)
  await copyFile(
    path.join(repo, "data/research", f),
    path.join(out, "evidence", f),
  );
console.log(
  `Website data: ${data.points.length} active points; ${upstreamData.points.length} upstream points preserved in original downloads, ${data.supersededPoints.length} superseded/display-labelled records archived; ${data.configurations.length} configurations, ${data.mappings.length} references.`,
);
console.log(`API prices: ${coverage.maintainedModels} maintained, ${coverage.upstreamOnlyModels} upstream-only, ${coverage.missingModels} missing / ${coverage.totalModels} models.`);
if (coverage.differences.length) console.warn(`API reference differences (review source dates and conditions): ${coverage.differences.join(", ")}. Original adopted points remain in upstream downloads and the superseded archive.`);
if (coverage.unusedModels.length) console.warn(`API prices recorded ahead of upstream model coverage: ${coverage.unusedModels.join(", ")}.`);
