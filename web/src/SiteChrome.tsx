// The site header and footer. The explorer renders them live; build-pages.mjs
// renders the same components to static HTML for the provider and model
// pages, so every page shares one navigation and one footer.
import type { MouseEvent } from "react";
import { ArrowUpRight, Moon, Sun } from "@phosphor-icons/react";
import BrandIcon from "./BrandIcon";
import { htmlLang, tr } from "./domain";
import { compareIndexPath, explorerPath, methodologyPath } from "./pageLinks";
import type { Lang } from "./types";

/** Site name and positioning, shared by the explorer, static pages and exports. */
export const SITE_NAME = "Tokenews";
export const TAGLINE: Record<Lang, string> = {
  en: "Directory and news of models, makers and products for the AI era",
  zh: "AI 时代的模型、厂商、产品目录和资讯",
  ja: "AI時代のモデル・開発元・製品ディレクトリ＆ニュース",
};
/** The open-source project this site's data and methodology come from (MIT). */
export const REPO = "https://github.com/Fei2411/real-api-pricing";

export type NavKey = "explore" | "makers" | "providers" | "models" | "compare" | "news" | null;

/** In-app navigation handler: the explorer swaps views without a page load;
    static pages leave it out and follow the href. */
type Go = (() => void) | undefined;
const follow = (go: Go) =>
  go
    ? (e: MouseEvent) => {
        e.preventDefault();
        go();
      }
    : undefined;

const homePath = (lang: Lang) => explorerPath(lang);
const LANG_SWITCH: { code: Lang; label: string; title: string }[] = [
  { code: "en", label: "EN", title: "English" },
  { code: "zh", label: "中文", title: "中文" },
  { code: "ja", label: "日本語", title: "日本語" },
];

export function SiteHeader({
  lang,
  current,
  onExplore,
  onThemeToggle,
  onLanguage,
  languageHrefs,
}: {
  lang: Lang;
  current: NavKey;
  onExplore?: () => void;
  /** Static pages wire the toggle with an inline script instead. */
  onThemeToggle?: () => void;
  onLanguage?: (lang: Lang) => void;
  /** The same page in all languages, for static pages. */
  languageHrefs?: Record<Lang, string>;
}) {
  const t = (en: string, cn: string, ja: string) => tr(lang, en, cn, ja);
  const prefix = lang === "en" ? "" : `/${lang}`;
  const nav: [NavKey, string, string, Go][] = [
    ["explore", homePath(lang), t("Explore", "数据探索", "探索"), onExplore],
    ["makers", `${prefix}/makers/`, t("Makers", "厂商", "開発元"), undefined],
    ["providers", `${prefix}/providers/`, t("Providers", "供应商", "プロバイダー"), undefined],
    ["models", `${prefix}/models/`, t("Models", "模型", "モデル"), undefined],
    ["compare", compareIndexPath(lang), t("Compare", "对比", "比較"), undefined],
    // News is English-only, so all languages link to /news/.
    ["news", "/news/", t("News", "资讯", "ニュース"), undefined],
  ];
  return (
    <header className="site-header">
      <div className="header-inner">
        <a className="brand" href={homePath(lang)} onClick={follow(onExplore)}>
          <BrandIcon size={24} />
          <span>{SITE_NAME}</span>
        </a>
        <nav aria-label={t("Main navigation", "主导航", "メインナビゲーション")}>
          {nav.map(([key, href, label, go]) => (
            <a
              key={key}
              className={current === key ? "nav-link current" : "nav-link"}
              aria-current={current === key ? "page" : undefined}
              href={href}
              onClick={follow(go)}
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="header-actions">
          <button
            className="icon-button theme-toggle"
            onClick={onThemeToggle}
            aria-label={t("Toggle dark mode", "切换深浅色模式", "ダークモードを切り替え")}
            title={t("Toggle dark mode", "切换深浅色模式", "ダークモードを切り替え")}
          >
            <Moon size={17} className="theme-icon-moon" />
            <Sun size={17} className="theme-icon-sun" />
          </button>
          <div
            className="segmented language-switch"
            role="group"
            aria-label={t("Language", "语言", "言語")}
          >
            {LANG_SWITCH.map(({ code, label, title }) =>
              languageHrefs ? (
                <a
                  key={code}
                  href={languageHrefs[code]}
                  hrefLang={htmlLang(code)}
                  lang={htmlLang(code)}
                  data-lang={code}
                  aria-current={lang === code ? "true" : undefined}
                  title={title}
                >
                  {label}
                </a>
              ) : (
                <button
                  key={code}
                  type="button"
                  lang={htmlLang(code)}
                  aria-pressed={lang === code}
                  onClick={() => onLanguage?.(code)}
                  title={title}
                >
                  {label}
                </button>
              ),
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({
  lang,
  onMethod,
}: {
  lang: Lang;
  onMethod?: () => void;
}) {
  const t = (en: string, cn: string, ja: string) => tr(lang, en, cn, ja);
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <span className="footer-brand">
          <BrandIcon size={18} />
          {SITE_NAME}
        </span>
        <p>{TAGLINE[lang]}</p>
        <nav aria-label={t("Footer", "页脚", "フッター")}>
          <a href={compareIndexPath(lang)}>
            {t("Comparisons", "模型对比", "モデル比較")}
          </a>
          <a href={methodologyPath(lang)} onClick={follow(onMethod)}>
            {t("Methodology", "方法与来源", "算出方法と出典")}
          </a>
          <a href={`${REPO}/blob/main/SOURCES.md`} target="_blank" rel="noreferrer">
            {t("Sources & attribution", "来源与署名", "出典・クレジット")}
            <ArrowUpRight size={12} />
          </a>
          <a href="/data/points.json" download>
            {t("Open data", "开放数据", "オープンデータ")}
          </a>
          <a href="/news/feed.xml">RSS</a>
          <a href="/llms.txt">llms.txt</a>
          <a href={REPO} target="_blank" rel="noreferrer">
            {t("Based on Real API Pricing (MIT)", "基于 Real API Pricing（MIT）", "Real API Pricing（MIT）に基づく")}
            <ArrowUpRight size={12} />
          </a>
        </nav>
      </div>
    </footer>
  );
}
