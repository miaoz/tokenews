import { Component, type ErrorInfo, type ReactNode } from "react";
import BrandIcon from "./BrandIcon";
import { tr } from "./domain";
import type { Lang } from "./types";

const REPO = "https://github.com/FeiZhuLulu/real-api-pricing";

function detectLang(): Lang {
  const hash = /[#&]lang=(en|zh|ja)\b/.exec(location.hash)?.[1];
  if (hash === "en" || hash === "zh" || hash === "ja") return hash;
  try {
    const stored = localStorage.getItem("pricing-language");
    if (stored === "zh" || stored === "ja") return stored;
  } catch {
    // Language preference is optional.
  }
  return "en";
}

export default class ErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Application rendering failed:", error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    const lang = detectLang();
    const t = (en: string, cn: string, ja: string) => tr(lang, en, cn, ja);

    return (
      <main className="boot" role="alert">
        <BrandIcon size={32} />
        <h1>{t("Something went wrong", "页面出错了", "ページの表示に失敗しました")}</h1>
        <p>
          {t(
            "The page hit an error and stopped rendering. Reloading usually fixes it.",
            "页面渲染出错，重新加载通常即可恢复。",
            "レンダリング中にエラーが発生しました。通常は再読み込みで回復します。",
          )}
        </p>
        <div className="boot-actions">
          <button className="primary" onClick={() => location.reload()}>
            {t("Try again", "重试", "再試行")}
          </button>
          <a href={REPO}>{t("Open the source data", "打开源数据", "元データを開く")}</a>
        </div>
      </main>
    );
  }
}
