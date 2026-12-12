import { isPriceDate, isPriceVariantActive } from './priceValidity.mjs';
import { intlLocale, tr } from "./domain";
import type { SiteData } from "./types";

export interface ApiPriceVariant {
  validFrom?: string;
  validUntil?: string;
  id: string;
  label: { en: string; zh: string; ja?: string };
  currency: string;
  region?: string;
  serviceTier?: string;
  /** Inclusive billing thresholds for input tokens; null means no upper tier bound. */
  context?: { min: number; max: number | null };
  rates: { input: number; cachedInput: number | null; output: number; cacheWrite?: number | null };
  notes?: { en: string; zh: string; ja?: string };
}
export interface ApiPriceModel {
  id: string;
  provider: string;
  source: string;
  additionalSources?: string[];
  checkedAt: string;
  defaultVariant: string;
  referenceInput?: 'cacheWrite';
  variants: ApiPriceVariant[];
  recordUrl: string;
  notes?: { en: string; zh: string; ja?: string };
}
export interface ApiPriceCatalog {
  version: 1;
  unit: "per_million_tokens";
  updatedAt: string | null;
  models: Record<string, ApiPriceModel>;
}
export interface ApiPriceReference {
  asOf?: string;
  origin: "maintained" | "upstream";
  variant: ApiPriceVariant;
  variants: ApiPriceVariant[];
  prices: { cached: number | null; input: number; output: number; currency: string };
  source: string | null;
  additionalSources?: string[];
  checkedAt: string | null;
  recordUrl: string | null;
  notes?: { en: string; zh: string; ja?: string };
  blended: number | null;
}

/** Current API references are separate from the prices used to adopt quotas. */
export function apiPriceReference(data: SiteData, model: string, asOf = new Date().toISOString().slice(0, 10)): ApiPriceReference | null {
  if (!isPriceDate(asOf)) throw new Error("Invalid API reference date");
  const own = data.apiPrices && Object.hasOwn(data.apiPrices.models, model) ? data.apiPrices.models[model] : undefined;
  if (own) {
    const preferred = own.variants.find((v) => v.id === own.defaultVariant);
    if (!preferred) throw new Error(`Missing default API price variant: ${model}`);
    // Keep the reviewed default while active; only roll to the same billing scope.
    const active = own.variants.filter(v => isPriceVariantActive(v, asOf));
    const variant = active.find(v => v.id === preferred.id) ?? active.find(v =>
      v.currency === preferred.currency && v.region === preferred.region && v.serviceTier === preferred.serviceTier
      && v.context?.min === preferred.context?.min && v.context?.max === preferred.context?.max);
    if (!variant) return null; // Never represent a future/expired tier as today's price.
    const { input, cachedInput, output } = variant.rates;
    const freshInput = own.referenceInput === 'cacheWrite' ? variant.rates.cacheWrite : input;
    const mix = data.conventions.standardTokenMix;
    const conversion = variant.currency === "USD" ? 1 : variant.currency === "CNY" ? data.conventions.usdPerCny : null;
    return {
      origin: "maintained", asOf, variant, variants: own.variants,
      prices: { cached: cachedInput, input, output, currency: variant.currency },
      source: own.source, additionalSources: own.additionalSources, checkedAt: own.checkedAt, recordUrl: own.recordUrl, notes: own.notes,
      blended: cachedInput !== null && conversion !== null && freshInput != null
        ? (mix.cache * cachedInput + mix.input * freshInput + mix.output * output) / conversion : null,
    };
  }
  // Quota scenarios carry calculation inputs, not independent API references.
  const points = data.points.filter((p) => p.model === model && p.price_origin !== "maintained-estimate").sort((a, b) =>
    a.real_usd_per_mtok - b.real_usd_per_mtok || (a.price_usd ?? 0) - (b.price_usd ?? 0));
  const point = points.find((p) => p.billing === "metered" && p.list_price) ?? points.find((p) => p.list_price);
  if (!point?.list_price) return null;
  const lp = point.list_price;
  const variant: ApiPriceVariant = {
    id: "upstream", label: { en: "Upstream reference", zh: "上游参考价", ja: "上流参照価格" }, currency: lp.currency,
    rates: { cachedInput: lp.cached, input: lp.input, output: lp.output },
  };
  return {
    origin: "upstream", variant, variants: [variant], prices: lp,
    source: null, checkedAt: null, recordUrl: null,
    blended: point.list_blended_usd_per_mtok,
  };
}

export function formatApiAmount(amount: number | null | undefined, currency: string): string {
  return amount == null ? "—" : new Intl.NumberFormat("en-US", {
    style: "currency", currency, minimumFractionDigits: 0, maximumSignificantDigits: 6,
  }).format(amount);
}

const API_LABEL_JA: [RegExp, string][] = [
  [/\bStandard\b/gi, "標準"],
  [/\bPriority\b/gi, "優先"],
  [/\bBatch File\b/gi, "バッチファイル"],
  [/\bBatch\b/gi, "バッチ"],
  [/\bFlex\b/gi, "フレックス"],
  [/\bFast mode\b/gi, "高速モード"],
  [/\bFast\b/gi, "高速"],
  [/\bUltrafast\b/gi, "超高速"],
  [/\binternational\b/gi, "国際版"],
  [/\bGlobal cross-region\b/gi, "グローバルクロスリージョン"],
  [/\bGlobal\b/gi, "グローバル"],
  [/\bChina Mainland\b/gi, "中国本土"],
  [/\bChina\b/gi, "中国"],
  [/\bBeijing\b/gi, "北京"],
  [/\bSingapore\b/gi, "シンガポール"],
  [/\bUS-only\b/gi, "米国限定"],
  [/\bimplicit cache\b/gi, "暗黙キャッシュ"],
  [/\bexplicit cache\b/gi, "明示キャッシュ"],
  [/\bcache TTL\b/gi, "キャッシュ TTL"],
  [/\bcache\b/gi, "キャッシュ"],
  [/\blong context\b/gi, "長コンテキスト"],
  [/\bnon-regional inference\b/gi, "リージョン指定なし推論"],
  [/\bregional inference\b/gi, "リージョン限定推論"],
  [/\btemporary discount\b/gi, "期間限定割引"],
  [/\blimited-time discount\b/gi, "期間限定割引"],
  [/\btemporary (\d+%) off\b/gi, "期間限定 $1 割引"],
  [/\bpublished list\b/gi, "公式定価"],
  [/\bintroductory\b/gi, "導入価格"],
  [/\binvitation only\b/gi, "招待制"],
  [/\bthrough (\d{4}-\d{2}-\d{2})\b/gi, "$1 まで"],
  [/\bfrom (\d{4}-\d{2}-\d{2})\b/gi, "$1 から"],
  [/\bPaid\b/gi, "有料"],
  [/\binput\b/gi, "入力"],
  [/\bserverless\b/gi, "サーバーレス"],
];

function apiLabelJa(label: ApiPriceVariant["label"]): string {
  if (label.ja) return label.ja;
  return API_LABEL_JA.reduce((s, [re, rep]) => s.replace(re, rep), label.en);
}

export function apiPriceScope(variant: ApiPriceVariant, lang: string): string {
  const parts = [
    lang === "zh" ? variant.label.zh : lang === "ja" ? apiLabelJa(variant.label) : variant.label.en,
  ];
  const tiers: Record<string, [string, string, string]> = {
    standard: ["Standard", "标准档", "標準"],
    batch: ["Batch", "批处理", "バッチ"],
    flex: ["Flex", "弹性档", "フレックス"],
    fast: ["Fast", "快速档", "高速"],
    ultrafast: ["Ultrafast", "极速档", "超高速"],
  };
  if (variant.serviceTier) {
    const tier = tr(
      lang,
      tiers[variant.serviceTier]?.[0] ?? variant.serviceTier,
      tiers[variant.serviceTier]?.[1] ?? variant.serviceTier,
      tiers[variant.serviceTier]?.[2] ?? variant.serviceTier,
    );
    if (!parts[0].toLowerCase().includes(tier.toLowerCase())) parts.push(tier);
  }
  if (variant.region)
    parts.push(
      variant.region === "global"
        ? tr(lang, "Global", "全球", "グローバル")
        : /^[A-Z]{2}$/.test(variant.region)
          ? new Intl.DisplayNames([intlLocale(lang)], { type: "region" }).of(variant.region)!
          : variant.region,
    );
  if (variant.context) {
    const { min, max } = variant.context;
    const fmt = (n: number) => n.toLocaleString("en-US");
    const range = min === 0 && max !== null ? `≤ ${fmt(max)}`
      : max === null && min > 0 ? `≥ ${fmt(min)}`
      : max !== null ? `${fmt(min)}–${fmt(max)}` : tr(lang, "all billing lengths", "全部计费长度档位", "全入力長対象");
    parts.push(tr(lang, `${range} input tokens`, `输入 ${range} tokens`, `入力 ${range} トークン`));
  }
  return parts.join(" · ");
}
