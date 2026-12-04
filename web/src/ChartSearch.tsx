import { useEffect, useRef, useState } from "react";
import { MagnifyingGlass, X } from "@phosphor-icons/react";
import type { Lang, Row } from "./types";
import {
  type Lock,
  type SearchCandidates,
  type SearchGroupCandidate,
  type SearchHits,
  accessLine,
  displayPlan,
  number,
  price,
  tr,
} from "./domain";
import { BrandMarks } from "./ProviderLogo";
import { missingReason, type UnplottedRow } from "./chartCoverage";
import { modelPagePath } from "./pageLinks";

const MODEL_CAP = 5;
const PLAN_CAP = 5;
const POINT_CAP = 6;
const LIST_ID = "chart-search-list";

type Entry =
  | { kind: "model" | "plan"; candidate: SearchGroupCandidate }
  | { kind: "point"; row: Row };

export default function ChartSearch({
  query,
  lock,
  candidates,
  hits,
  lang,
  onSearch,
  unplotted = [],
}: {
  query: string;
  lock: Lock | null;
  candidates: SearchCandidates;
  hits: SearchHits;
  lang: Lang;
  onSearch: (find: string, lock: Lock | null) => void;
  unplotted?: UnplottedRow[];
}) {
  const t = (en: string, cn: string, ja: string) => tr(lang, en, cn, ja);
  const [open, setOpen] = useState(() => !!(query || lock));
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(-1);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const models = candidates.models.slice(0, MODEL_CAP);
  const plans = candidates.plans.slice(0, PLAN_CAP);
  const points = candidates.points.slice(0, POINT_CAP);
  // Keyboard highlight indexes one flat list; rendering splits it into
  // sections (models, then plans, then single points).
  const entries: Entry[] = [
    ...models.map((candidate) => ({ kind: "model" as const, candidate })),
    ...plans.map((candidate) => ({ kind: "plan" as const, candidate })),
    ...points.map((row) => ({ kind: "point" as const, row })),
  ];
  const showList = focused && !!query && !lock;

  useEffect(() => {
    if (open && !lock) input.current?.focus();
  }, [open, lock]);

  // Clicking away dismisses only the suggestion list, never the query.
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node))
        setFocused(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);

  const choose = (e: Entry) => {
    setActive(-1);
    onSearch(
      query,
      e.kind === "point"
        ? { kind: "point", value: e.row.point.id }
        : { kind: e.kind, value: e.candidate.value },
    );
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!entries.length) return;
      e.preventDefault();
      setActive((a) =>
        e.key === "ArrowDown"
          ? Math.min(a + 1, entries.length - 1)
          : Math.max(a - 1, -1),
      );
    } else if (e.key === "Enter") {
      const e0 = active >= 0 ? entries[active] : entries[0];
      if (e0) {
        e.preventDefault();
        choose(e0);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (lock) onSearch(query, null);
      else if (query) onSearch("", null);
      else setOpen(false);
    }
  };

  let status = "";
  if (hits.locked) {
    const l = hits.locked;
    status =
      l.kind === "model"
        ? t(`Model locked: ${l.label} · ${l.points} points`, `已锁定模型 ${l.label} · ${l.points} 个点`, `モデル固定中：${l.label} · ${l.points} 点`)
        : l.kind === "plan"
          ? t(`Plan locked: ${l.label} · ${l.points} points`, `已锁定套餐 ${l.label} · ${l.points} 个点`, `プラン固定中：${l.label} · ${l.points} 点`)
          : t(`Locked ${l.label}`, `已锁定 ${l.label}`, `固定中：${l.label}`);
  } else if (hits.lockMissing)
    status = t(
      "The locked point is outside the current selection",
      "锁定的数据点不在当前筛选范围内",
      "固定したデータ点は現在のフィルター範囲外です",
    );
  else if (query)
    status =
      t(
        `${hits.total} matches · ${hits.keys.size} marked`,
        `命中 ${hits.total} 个点 · 已标注 ${hits.keys.size} 个`,
        `${hits.total} 件一致 · ${hits.keys.size} 件表示中`,
      ) +
      (hits.total > hits.keys.size
        ? t(
            " (pick one from the list to mark only that point)",
            "（在列表中选一条可只标注它）",
            "（リストから 1 件選ぶとその項目のみ固定）",
          )
        : "");

  const chipPrefix = !hits.locked
    ? ""
    : hits.locked.kind === "model"
      ? t("Model: ", "模型：", "モデル：")
      : hits.locked.kind === "plan"
        ? t("Plan: ", "套餐：", "プラン：")
        : "";

  const optionBody = (e: Entry) => {
    if (e.kind === "point") {
      const r = e.row;
      return (
        <>
          <BrandMarks point={r.point} />
          <span>
            {r.point.model_display}
            <small>
              {displayPlan(r.point.plan, lang)} · {accessLine(r.point)} ·{" "}
              {price(r.point.real_usd_per_mtok)} · {number(r.score, lang)}
            </small>
          </span>
        </>
      );
    }
    const c = e.candidate;
    const small =
      e.kind === "model"
        ? t(
            `${c.points} plans · from ${price(c.cheapest)}/MTok · score ${number(c.score, lang)}`,
            `${c.points} 个套餐 · 最低 ${price(c.cheapest)}/MTok · 分数 ${number(c.score, lang)}`,
            `${c.points} プラン · 最安 ${price(c.cheapest)}/MTok · スコア ${number(c.score, lang)}`,
          )
        : (() => {
            const fee =
              c.row.point.billing === "metered"
                ? t("Metered API", "按量 API", "従量課金 API")
                : price(c.row.point.price_usd);
            return t(
              `${c.points} models · ${accessLine(c.row.point)} · ${fee}/mo`,
              `${c.points} 个模型 · ${accessLine(c.row.point)} · 月费 ${fee}`,
              `${c.points} モデル · ${accessLine(c.row.point)} · 月額 ${fee}`,
            );
          })();
    return (
      <>
        <BrandMarks point={c.row.point} />
        <span>
          {c.label}
          <small>{small}</small>
        </span>
      </>
    );
  };

  if (!open)
    return (
      <button
        className="chart-search-toggle"
        aria-label={t("Search plans and models", "搜索套餐与模型", "プラン・モデルを検索")}
        title={t("Search plans and models", "搜索套餐与模型", "プラン・モデルを検索")}
        onClick={() => setOpen(true)}
      >
        <MagnifyingGlass size={18} />
      </button>
    );
  return (
    <div className="chart-search-root" ref={root} onBlur={(e) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
    }}>
      <div className="chart-search" role="search">
        <MagnifyingGlass size={16} />
        {hits.locked && (
          <span className="chart-search-chip">
            <span className="chart-search-chip-label">
              {chipPrefix + hits.locked.label}
            </span>
            <button
              aria-label={t("Clear lock", "取消锁定", "固定を解除")}
              title={t("Clear lock", "取消锁定", "固定を解除")}
              onClick={() => {
                onSearch(query, null);
                input.current?.focus();
              }}
            >
              <X size={12} />
            </button>
          </span>
        )}
        <input
          ref={input}
          role="combobox"
          aria-expanded={showList}
          aria-controls={LIST_ID}
          aria-autocomplete="list"
          aria-activedescendant={
            active >= 0 ? `${LIST_ID}-option-${active}` : undefined
          }
          aria-label={t("Search plans and models", "搜索套餐与模型", "プラン・モデルを検索")}
          placeholder={t("Search a plan or model to mark…", "搜索套餐或模型并标注…", "プラン・モデルを検索して強調表示…")}
          value={query}
          onChange={(e) => {
            setActive(-1);
            // Typing always returns to the live match set: it drops the lock.
            onSearch(e.target.value, null);
          }}
          onFocus={() => setFocused(true)}
          onKeyDown={onKeyDown}
        />
        {(query || lock) && (
          <button
            className="chart-search-clear"
            aria-label={t("Clear search", "清空搜索", "検索をクリア")}
            title={t("Clear search", "清空搜索", "検索をクリア")}
            onClick={() => {
              onSearch("", null);
              input.current?.focus();
            }}
          >
            <X size={14} />
          </button>
        )}
      </div>
      {showList && (
        <div
          className="chart-search-list"
          // Keep the input focused while a suggestion is clicked.
          onMouseDown={(e) => e.preventDefault()}
        >
          <div role="listbox" id={LIST_ID}>
          {(
            [
              {
                kind: "model",
                items: models,
                total: candidates.models.length,
                title: t("Models (all plans)", "模型（跨全部套餐）", "モデル（全プラン横断）"),
              },
              {
                kind: "plan",
                items: plans,
                total: candidates.plans.length,
                title: t("Plans (all models)", "套餐（跨全部模型）", "プラン（全モデル横断）"),
              },
              {
                kind: "point",
                items: points,
                total: candidates.points.length,
                title: t("Single plan × model", "单个套餐 × 模型", "個別プラン × モデル"),
              },
            ] as const
          ).map((sec) => {
            if (!sec.items.length) return null;
            const base =
              sec.kind === "model"
                ? 0
                : sec.kind === "plan"
                  ? models.length
                  : models.length + plans.length;
            return (
              <div key={sec.kind} role="presentation">
                <div className="chart-search-section" role="presentation">
                  {sec.title}
                </div>
                {sec.items.map((it, i) => {
                  const flat = base + i;
                  const entry: Entry =
                    sec.kind === "point"
                      ? { kind: "point", row: it as Row }
                      : {
                          kind: sec.kind,
                          candidate: it as SearchGroupCandidate,
                        };
                  return (
                    <button
                      key={`${entry.kind}:${sec.kind === "point" ? (it as Row).point.id : (it as SearchGroupCandidate).value}`}
                      id={`${LIST_ID}-option-${flat}`}
                      role="option"
                      aria-selected={flat === active}
                      className={`chart-search-option${flat === active ? " is-active" : ""}`}
                      onMouseEnter={() => setActive(flat)}
                      onClick={() => choose(entry)}
                    >
                      {optionBody(entry)}
                    </button>
                  );
                })}
                {sec.total > sec.items.length && (
                  <div className="chart-search-more">
                    {t(
                      `${sec.total - sec.items.length} more`,
                      `还有 ${sec.total - sec.items.length} 条`,
                      `ほか ${sec.total - sec.items.length} 件`,
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {!entries.length && !unplotted.length && (
            <div className="chart-search-empty">
              {t("No matching plan or model", "没有匹配的套餐或模型", "一致するプラン・モデルがありません")}
            </div>
          )}
        </div>
      {!!query && !lock && unplotted.length > 0 && (
        <div className="chart-search-unplotted" role="status">
          <strong>{t("Why not plotted?", "为何没有绘制？", "プロットされていない理由")}</strong>
          {unplotted.slice(0, 5).map(r => <div key={`${r.model ?? r.label}:${r.reason}`}>
            {r.model ? <a href={modelPagePath(r.model, lang)}>{r.label}</a> : <span>{r.label}</span>}
            <small>{missingReason(r.reason, lang)}</small>
          </div>)}
          {unplotted.length > 5 && <small>{t("More results in source coverage below the chart.", "更多结果见图下的来源覆盖。", "他の未プロット項目は下の網羅状況で確認できます。")}</small>}
        </div>
      )}
        </div>
      )}
      {status && (
        <small className="chart-search-status" aria-live="polite">
          {status}{unplotted.length ? t(` · ${unplotted.length} not plotted (focus search for reasons)`, ` · ${unplotted.length} 个缺失原因（聚焦搜索可查看）`, ` · ${unplotted.length} 件未プロット（検索欄にフォーカスして理由を表示）`) : ""}
        </small>
      )}

    </div>
  );
}
