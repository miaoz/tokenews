// URLs of the static maker, provider and model pages. scripts/build-pages.mjs
// imports this module too, so the explorer's links and the generated pages
// share one definition of maker, slug and anchor.
//
// Terms follow the explorer: a maker (厂商) builds the model — the dataset's
// `vendor`; a provider (供应商) sells access to it — the `channel`, such as
// OpenCode or Command Code, whose plan tiers each serve a set of models.
import type { Lang } from "./types";

interface PagePoint {
  vendor: string;
  model: string;
}

/** Model maker for the maker pages: Muse is Meta's, Nemotron is NVIDIA's,
    and the rest of the dataset's "other" vendor is grouped as "Other". */
export const pageMaker = (p: PagePoint): string =>
  p.vendor === "Muse"
    ? "Meta"
    : p.model.startsWith("nemotron")
      ? "NVIDIA"
      : p.vendor === "other"
        ? "Other"
        : p.vendor;

/** Dot-free so hosts never mistake "claude-opus-5.5" for a file extension. */
export const pageSlug = (s: string): string =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const prefix = (lang: Lang) => (lang === "en" ? "" : `/${lang}`);

/** The explorer with optional hash state; English, the default, adds no lang. */
export const explorerPath = (lang: Lang, params = ""): string => {
  const hash = [lang !== "en" ? `lang=${lang}` : "", params].filter(Boolean).join("&");
  return hash ? `/#${hash}` : "/";
};

// The methodology as a static page; the explorer also shows it in place.
export const methodologyPath = (lang: Lang): string => `${prefix(lang)}/methodology/`;

export const makerPagePath = (maker: string, lang: Lang): string =>
  `${prefix(lang)}/makers/${pageSlug(maker)}/`;

export const providerPagePath = (channel: string, lang: Lang): string =>
  `${prefix(lang)}/providers/${pageSlug(channel)}/`;

/** Anchor of one plan tier on its provider page. */
export const planAnchor = (planId: string): string => `plan-${pageSlug(planId)}`;

export const planPagePath = (channel: string, planId: string, lang: Lang): string =>
  `${providerPagePath(channel, lang)}#${planAnchor(planId)}`;

export const modelPagePath = (model: string, lang: Lang): string =>
  `${prefix(lang)}/models/${pageSlug(model)}/`;

export const compareIndexPath = (lang: Lang): string => `${prefix(lang)}/compare/`;

export const customComparePath = (lang: Lang, a: string, b = ""): string => {
  const query = new URLSearchParams();
  if (a) query.set("a", a);
  if (b) query.set("b", b);
  return compareIndexPath(lang) + (query.size ? `?${query}` : "");
};

/** Stable for both naming orders, including after the curated list is edited. */
export const comparePagePath = (a: string, b: string, lang: Lang): string =>
  `${compareIndexPath(lang)}${[pageSlug(a), pageSlug(b)].sort().join("-vs-")}/`;
