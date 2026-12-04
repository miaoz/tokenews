import { useEffect, useRef } from "react";
import type { Row, State } from "./types";
import type { ChartHandle } from "./Chart";
import { BrandMarks } from "./ProviderLogo";
import ResizeHandle from "./ResizeHandle";
import { useIncremental } from "./useIncremental";
import { useTheme } from "./theme";
import { dotColors } from "./palette";
import {
  accessLine,
  allowance,
  barWidth,
  color,
  displayPlan,
  price,
  tableRows,
  feeBands,
  tr,
  unmeteredNote,
} from "./domain";
import { fontForLang } from "./chartLabels";

const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[c]!,
  );

export default function Ranking({
  rows,
  state,
  axis,
  highlight,
  onSelect,
  handle,
  onQuery,
}: {
  rows: Row[];
  state: State;
  axis: { low: number; high: number };
  highlight: string | null;
  onSelect: (rows: Row[]) => void;
  handle: React.RefObject<ChartHandle | null>;
  onQuery: (query: string) => void;
}) {
  const lang = state.lang,
    isPrice = state.view === "price";
  const t = (en: string, cn: string, ja: string) => tr(lang, en, cn, ja);
  const dark = useTheme() === "dark";
  const scrollRef = useRef<HTMLDivElement>(null);
  const sorted = tableRows(rows, {
    ...state,
    sort: isPrice ? "price" : "allowance",
    direction: isPrice ? "asc" : "desc",
  });
  const signature = sorted.map((r) => r.key).join("|");
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = 0;
    el.scrollLeft = 0;
  }, [signature, state.view]);
  const { limit, sentinel } = useIncremental(sorted.length, signature + state.view, scrollRef, 60);
  const value = (r: Row) =>
    isPrice ? r.point.real_usd_per_mtok : r.point.monthly_yi!;
  const bar = (r: Row) => barWidth(value(r), axis);
  const decades = Math.round(Math.log10(axis.high / axis.low));
  const scaleNote = t("log scale · 10× per tick", "对数刻度 · 每格 10 倍", "対数目盛 · 1目盛あたり10倍");
  const formatted = (r: Row) =>
    isPrice
      ? price(value(r)) +
        (value(r) === 0 ? " · " + unmeteredNote(r.point, state.lang) : "")
      : allowance(r.point, state.lang);
  const unit = isPrice ? "USD / MTok" : t("tokens / month", "token / 月", "トークン / 月");
  const heading = isPrice
    ? t("Real price ranking", "真实单价排名", "実質単価ランキング")
    : t("Monthly allowance ranking", "月额度排名", "月間上限ランキング");
  const band = feeBands.find((b) => b.id === state.feeBand);
  const title =
    heading +
    (!isPrice && band ? ` · ${t("Monthly fee", "月费", "月額料金")} ${band.label}` : "");
  const regionLabel = t(`${title}, scrollable list`, `${title}，可滚动列表`, `${title}（スクロール可能リスト）`);
  useEffect(() => {
    handle.current = {
      download: async (format) => {
        // Dense rows keep a full ~260-row PNG under common canvas height limits.
        const bg = dark ? "#15181c" : "#ffffff";
        const ink = dark ? "#eceef1" : "#16191d";
        const muted = dark ? "#a0a8b3" : "#5b636e";
        const rule = dark ? "#262b31" : "#edf0f3";
        const track = dark ? "#23282e" : "#f0f2f5";
        const width = 1100,
          rowH = sorted.length > 40 ? 54 : 86,
          height = 130 + Math.max(sorted.length, 1) * rowH;
        const scale =
          format === "png"
            ? Math.max(1, Math.min(2, Math.floor(16384 / Math.max(height, 1))))
            : 1;
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${bg}"/><g font-family="${escape(fontForLang(lang))}" fill="${ink}"><text x="32" y="44" font-size="23" font-weight="600">${escape(title)}</text><text x="32" y="72" font-size="12" fill="${muted}">${escape(`${sorted.length} ${t("filtered rows", "条筛选结果", "件の一致項目")} · ${unit} · ${t("Bars use a logarithmic scale, 10× per tick", "条形为对数刻度，每格 10 倍", "バーは対数目盛（1目盛あたり10倍）")} · Real API Pricing`)}</text>${sorted
          .map((r, i) => {
            const y = 112 + i * rowH;
            const titleSize = rowH < 70 ? 14 : 16,
              metaSize = rowH < 70 ? 11 : 12,
              valueSize = rowH < 70 ? 16 : 18;
            const fill = dotColors(color(r.point), dark).fill;
            return `<text x="32" y="${y}" fill="${muted}" font-size="13">${i + 1}</text><text x="75" y="${y}" font-size="${titleSize}" font-weight="600">${escape(r.point.model_display)}</text><text x="75" y="${y + 20}" font-size="${metaSize}" fill="${muted}">${escape(displayPlan(r.point.plan, state.lang) + " · " + accessLine(r.point))}</text><rect x="580" y="${y - 9}" width="280" height="7" rx="3.5" fill="${track}"/><rect x="580" y="${y - 9}" width="${bar(r) * 2.8}" height="7" rx="3.5" fill="${fill}"/>${Array.from({ length: decades - 1 }, (_, k) => `<line x1="${580 + (280 * (k + 1)) / decades}" x2="${580 + (280 * (k + 1)) / decades}" y1="${y - 11}" y2="${y}" stroke="${muted}" stroke-opacity="0.35"/>`).join("")}<text x="1068" y="${y}" text-anchor="end" font-size="${valueSize}" font-weight="600">${escape(formatted(r))}</text><line x1="32" x2="1068" y1="${y + Math.min(40, rowH - 12)}" y2="${y + Math.min(40, rowH - 12)}" stroke="${rule}"/>`;
          })
          .join("")}</g></svg>`;
        const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
        let url = URL.createObjectURL(blob);
        try {
          if (format === "png") {
            const img = new Image();
            img.src = url;
            await img.decode();
            const canvas = document.createElement("canvas");
            canvas.width = width * scale;
            canvas.height = height * scale;
            const ctx = canvas.getContext("2d")!;
            ctx.scale(scale, scale);
            ctx.drawImage(img, 0, 0);
            const png = await new Promise<Blob>((resolve, reject) =>
              canvas.toBlob(
                (b) =>
                  b ? resolve(b) : reject(new Error("PNG export failed")),
                "image/png",
              ),
            );
            URL.revokeObjectURL(url);
            url = URL.createObjectURL(png);
          }
          const link = document.createElement("a");
          link.href = url;
          link.download = `tokenews-${state.view}-${state.lang}${!isPrice ? `-fee-${state.feeBand}` : ""}.${format}`;
          link.click();
        } finally {
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
      },
    };
    return () => {
      handle.current = null;
    };
  });
  return (
    <section className="web-ranking" aria-label={title}>
      <div
        className="ranking-scroll"
        ref={scrollRef}
        tabIndex={0}
        role="region"
        aria-label={regionLabel}
      >
        <div className="ranking-columns" aria-hidden={sorted.length === 0}>
          <span>#</span>
          <span>{t("Model · plan & channel", "模型 · 套餐与渠道", "モデル · プラン＆チャネル")}</span>
          <span>
            {(isPrice
              ? t("Cheapest first", "由低到高", "安い順")
              : t("Largest first", "由多到少", "多い順")) +
              " · " +
              scaleNote}
          </span>
          <span>{unit}</span>
        </div>
        {sorted.length ? (
          <>
            {sorted.slice(0, limit).map((r, i) => {
              const fill = dotColors(color(r.point), dark).fill;
              const faded = highlight !== null && r.point.channel !== highlight;
              return (
                <button
                  className={`ranking-row${faded ? " is-faded" : ""}`}
                  key={r.key}
                  onClick={() => onSelect([r])}
                >
                  <span className="rank-number">{i + 1}</span>
                  <span className="rank-identity">
                    <strong className="model-with-logo">
                      <BrandMarks point={r.point} size={24} />
                      <span className="model-name">
                        {r.point.model_display}
                        <span className="rank-plan">
                          {displayPlan(r.point.plan, state.lang)}
                        </span>
                      </span>
                    </strong>
                    <small>
                      <i style={{ background: fill }} />
                      {accessLine(r.point)}
                    </small>
                  </span>
                  <span
                    className="rank-bar"
                    aria-hidden="true"
                    style={{ "--decade": `${100 / decades}%` } as React.CSSProperties}
                  >
                    <span style={{ width: `${bar(r)}%`, background: fill }} />
                  </span>
                  <span className="rank-value">
                    <strong>
                      {isPrice ? price(value(r)) : allowance(r.point, state.lang)}
                    </strong>
                    <small>
                      {isPrice
                        ? r.point.billing === "metered"
                          ? t("Pay as you go", "按量计费", "従量課金")
                          : r.point.monthly_yi === null
                            ? unmeteredNote(r.point, state.lang) +
                              " · " +
                              price(r.point.price_usd) +
                              t(" / mo", " / 月", " / 月")
                            : allowance(r.point, state.lang) +
                              t(" tokens / mo", " token / 月", " トークン / 月")
                        : price(r.point.price_usd) + t(" / mo", " / 月", " / 月")}
                    </small>
                  </span>
                </button>
              );
            })}
            {limit < sorted.length && (
              <div className="sentinel-row" aria-hidden="true">
                <span ref={(el) => void (sentinel.current = el)}>
                  {t("Loading more…", "正在加载更多…", "さらに読み込み中…")}
                </span>
              </div>
            )}
          </>
        ) : (
          <div className="empty">
            <h3>{t("No matching results", "没有匹配的结果", "一致する結果がありません")}</h3>
            <button onClick={() => onQuery("")}>
              {t("Clear search", "清除搜索", "検索をクリア")}
            </button>
          </div>
        )}
      </div>
      <ResizeHandle
        target={scrollRef}
        label={t(
          "Drag to resize the list · double-click to reset",
          "拖动调整列表高度，双击恢复",
          "ドラッグでリストの高さを調整・ダブルクリックでリセット",
        )}
      />
      <small className="ranking-scale-note" aria-hidden="true">
        {scaleNote}
      </small>
    </section>
  );
}
