import type { Lock } from "./domain";
import type { ApiPriceCatalog } from "./apiPrices";

export type Lang = "en" | "zh" | "ja";
export type View = "pareto" | "price" | "allowance" | "table" | "method";
export interface Point {
  id: string;
  plan_id: string;
  plan: string;
  /** International plan name for merged CN/global tiers, e.g. "Kimi Allegretto". */
  plan_en?: string | null;
  /** Domestic list price shown alongside the international USD fee, e.g. "¥199". */
  local_price?: string | null;
  model: string;
  model_display: string;
  vendor: string;
  channel: string;
  label: string;
  billing: string;
  price_origin?: 'maintained-api' | 'maintained-plan' | 'maintained-estimate';
  quota_is_estimated?: boolean;
  /** Model-specific usage values consume proportional shares of one allowance. */
  quota_pool?: 'proportional';
  quota_pool_fractions?: { monthly: number; fiveHour: number; weekly: number };
  /** USD usage value only when the allowance is devoted to this model. */
  single_model_window_usd?: { fiveHour: number; weekly: number };
  confidence: string;
  price_usd: number | null;
  original_price: number | null;
  currency: string;
  monthly_yi: number | null;
  monthly_tokens: number | null;
  real_usd_per_mtok: number;
  /** Bundled model that draws no quota: real price is $0 with no token denominator. */
  unmetered?: boolean;
  /** ISO date when a promotional unmetered period ends, if any. */
  promo_until?: string | null;
  /** Reviewed conditional boost with no published fixed expiry. */
  promo_condition?: 'capacity-limited';
  list_blended_usd_per_mtok: number | null;
  /** Quota basis: standard | anthropic | lowCache | gemini | geminiHelium | cacheWrite | measured. */
  workload?: string;
  /** Plan generation tag for legacy plans, e.g. "v2" on GLM existing-customer tiers. */
  plan_gen?: string;
  /** Date the quota data was sampled / the official source date, shown in the detail panel. */
  data_date?: string | null;
  /** Provenance of data_date: "sample" | "official" | "derived". */
  data_date_kind?: string | null;
  /** Anchor point a "derived" data_date is inherited from. */
  data_date_from?: string | null;
  /** Official metered API list prices per MTok in the vendor's own currency. */
  list_price?: { cached: number; input: number; output: number; currency: string } | null;
  source: string;
  /** English translation of the Chinese source field (data/i18n). */
  source_en?: string;
  source_ja?: string;
  // Notes and evidence: in site.json, but not in the explorer's explorer.json
  // (see PointNotes).
  note?: string;
  decision_note?: string;
  note_en?: string;
  decision_note_en?: string;
  note_ja?: string;
  decision_note_ja?: string;
  evidence?: { label: string; url: string }[];
}
export interface Configuration {
  configuration_id: string;
  board: string;
  model: string;
  variant: string;
  score: number;
  source_id?: string;
  source_created_at?: string | null;
  source_updated_at?: string | null;
  model_release_date?: string | null;
  n_trials?: number | null;
  n_successes?: number | null;
  score_provenance?: string | null;
  source_rank?: number;
  source_total?: number;
  source_rank_scope?: "comparison-group" | "leaderboard";
  score_is_estimated?: boolean | null;
  score_is_self_reported?: boolean | null;
  score_is_preliminary?: boolean;
  price_mapping_exclusion?: string | null;
  fallback_enabled?: boolean;
  fallback_observed?: boolean | null;
  agent_harness: string | null;
  reasoning_effort: string | null;
  service_mode: string | null;
  score_low: number | null;
  score_high: number | null;
  source: string;
  source_en?: string;
  archive?: string;
  checked_at?: string;
  /** The board's own label for this configuration (raw_record.variantLabel). */
  board_label?: string;
  /** The archived record's note in zh, en and ja (i18n-resolved, website-only). */
  record_note_zh?: string;
  record_note_en?: string;
  record_note_ja?: string;
  /** Local URL of the copied score archive under /data/evidence/. */
  archive_url?: string;
  task_metrics?: { seconds: number; tokens: number | null; tokenTasks: number | null; almost?: number; strict?: number };
  mean_cost_usd_per_task?: number | null;
  median_cost_per_task_usd?: number | null;
  median_cost_usd_per_task?: number | null;
}
export interface Mapping extends Omit<Configuration, "model"> {
  point_id: string;
  mapping_kind: string;
  mapping_confidence: string;
  mapping_note: string;
  quota_effort_matched: boolean | null;
}
/** Long-form provenance the explorer's first download (explorer.json) leaves
    out; it loads them from explorer-notes.json for the "Behind the number"
    dialog (loadData.ts). site.json keeps every field. */
export type PointNotes = Pick<
  Point,
  "note" | "decision_note" | "note_en" | "decision_note_en" | "note_ja" | "decision_note_ja" | "evidence"
>;
export type ConfigurationNotes = Pick<
  Configuration,
  "record_note_zh" | "record_note_en" | "record_note_ja" | "archive" | "archive_url"
>;
export interface SiteNotes {
  points: Record<string, PointNotes>;
  configurations: Record<string, ConfigurationNotes>;
}
export interface SiteData {
  version: number;
  generatedAt: string;
  /** Latest date of the data published by Tokenews, separate from the upstream snapshot. */
  siteUpdatedAt?: string;
  /** Current official API references maintained by Tokenews, separate from quota adoption. */
  apiPrices?: ApiPriceCatalog;
  /** Reviewed date transitions applied at load time, even if a scheduled rebuild fails. */
  apiPointSchedules?: { pointIds: string[]; alternatives: { validFrom?: string; validUntil?: string; point: Point }[] }[];
  /** Model identity is independent of subscription and API price coverage. */
  models?: { id: string; name: string; maker: string; source: string; checkedAt: string; releaseDate?: string }[];
  catalogUpdatedAt?: string;
  leaderboardUpdatedAt?: string | null;
  currentBoards?: string[];
  boardAliases?: Record<string, string>;
  leaderboardRefresh?: Record<string, {status:'updated'|'retained-previous'|'failed';attemptedAt:string;checkedAt:string;error?:string}>;
  leaderboardCoverage?: Record<string, {
    coverage?: string;
    recordNote?: {en:string;zh:string;ja?:string};
    excludedSourceRows?: {sourceId:string;label:string;reason:string;score:number;sourceRank:number;isDay1?:boolean}[];
    observed: number;
    matchedConfigurations: number;
    checkedAt: string;
    sourceUpdatedAt: string | null;
    retrievalMethod: string;
    unpriced: {model: string | null; label: string; score: number | null; reason: string; preliminary: boolean}[];
    excluded: {model: string | null; label: string; score: number | null; reason: string; preliminary: boolean}[];
  }>;
  points: Point[];
  supersededPoints?: Point[];
  codingPlanUpdatedAt?: string;
  codingPlanReviews?: {channel:string;models:string[];relatedModels?:string[];status:string;checkedAt:string;note:{en:string;zh:string;ja?:string};source:string}[];
  codingPlanWatch?: {checkedAt:string;intervalHours:number;failedSources:number;resolvedCount?:number;
    sources:{id:string;channel:string;url:string;status:string;lastSuccessAt?:string}[];
    pending:{id:string;channel:string;kind:string;url:string;detectedAt:string;after?:{label?:string}|null}[]};
  configurations: Configuration[];
  mappings: Mapping[];
  boards: Record<
    string,
    { name: string; metric: string; url: string; snapshot: string; checkedAt?: string; current?: boolean; retrievalMethod?: string }
  >;
  conventions: {
    usdPerCny: number;
    monthWeeks: number;
    exchangeRate: {
      date: string;
      source: string;
      labelEn: string;
      labelZh: string;
    };
    standardTokenMix: { cache: number; input: number; output: number };
    lowCacheTokenMix: { cache: number; input: number; output: number };
    geminiTokenMix?: { cache: number; input: number; output: number };
    geminiHeliumTokenMix?: { cache: number; input: number; output: number };
    anthropicTokenMix: { cache: number; cacheWrite: number; output: number };
  };
}
export type FilterKey =
  | "vendors"
  | "channels"
  | "plans"
  | "billing"
  | "confidence"
  | "harness"
  | "effort"
  | "modes";
export type AllowanceLayout = "list" | "cards" | "compare";
export interface State {
  feeBand: string;
  /** Presentation of the monthly-allowance view; other views ignore it. */
  layout: AllowanceLayout;
  /**
   * Allowance comparison slots in order: a point id once complete,
   * `plan:<planKey>` while only the plan is chosen, "" while empty.
   */
  compare: string[];
  /** Point ids shown as allowance cards, grouped by plan; empty shows none. */
  cards: string[];
  lang: Lang;
  view: View;
  board: string;
  selected: string[] | null;
  vendors: string[];
  channels: string[];
  plans: string[];
  billing: string[];
  confidence: string[];
  harness: string[];
  effort: string[];
  modes: string[];
  configuration: "all" | "summary";
  frontier: boolean;
  labels: "frontier" | "all" | "none";
  /** Chart search query: live-marks every matching point. */
  find: string;
  /** Locked scope from the suggestions: one point, one model across plans, or
      one plan across models; overrides the live match set. */
  lock: Lock | null;
  query: string;
  sort: string;
  direction: "asc" | "desc";
}
export interface Row {
  key: string;
  point: Point;
  mapping: Mapping | null;
  score: number | null;
}
export interface Group {
  key: string;
  /** Real price used for dominance and display; 0 for unmetered points. */
  price: number;
  /** Position on the log axis; unmetered groups sit on a dedicated "$0" slot. */
  plotPrice: number;
  score: number;
  rows: Row[];
}
