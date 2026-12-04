import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { DotsSixVertical, X } from "@phosphor-icons/react";
import type { Point, Row, State } from "./types";
import ProviderLogo from "./ProviderLogo";
import PlanModelPicker, { ALL_MODELS, planKey, planOptions } from "./PlanModelPicker";
import ResizeHandle from "./ResizeHandle";
import { useTheme } from "./theme";
import { dotColors } from "./palette";
import {
  allowance,
  barWidth,
  color,
  displayPlan,
  manufacturer,
  price,
  tableRows,
  tr,
} from "./domain";

/** Chosen points grouped into one card per plan, in the order plans were added. */
function cardGroups(points: Point[]): { key: string; points: Point[] }[] {
  const map = new Map<string, Point[]>();
  for (const p of points) map.set(planKey(p), [...(map.get(planKey(p)) ?? []), p]);
  return [...map].map(([key, ps]) => ({
    key,
    points: ps.sort((a, b) => (b.monthly_yi ?? 0) - (a.monthly_yi ?? 0) || a.id.localeCompare(b.id)),
  }));
}

export default function AllowanceCards({
  points,
  rows,
  state,
  axis,
  highlight,
  onChange,
  onSelect,
}: {
  /** Every allowance point, so a chosen card survives later filtering. */
  points: Point[];
  /** Filtered rows: they narrow the plans offered in the picker. */
  rows: Row[];
  state: State;
  axis: { low: number; high: number };
  highlight: string | null;
  onChange: (ids: string[]) => void;
  onSelect: (rows: Row[]) => void;
}) {
  const lang = state.lang;
  const t = (en: string, cn: string, ja: string) => tr(lang, en, cn, ja);
  const dark = useTheme() === "dark";
  const scrollRef = useRef<HTMLDivElement>(null);
  const [plan, setPlan] = useState("");
  const byId = new Map(points.map((p) => [p.id, p]));
  const chosen = state.cards.flatMap((id) => byId.get(id) ?? []);
  // Chosen points and the picker's selected plan stay listed even when the
  // filters now hide them.
  const chosenIds = new Set(state.cards);
  const options = planOptions([
    ...tableRows(rows, state).map((r) => r.point),
    ...points.filter((p) => chosenIds.has(p.id) || (plan !== "" && planKey(p) === plan)),
  ]);
  const groups = cardGroups(chosen);
  const decades = Math.round(Math.log10(axis.high / axis.low));
  const caption = t(
    "Largest first · log scale · 10× per tick",
    "由多到少 · 对数刻度 · 每格 10 倍",
    "多い順 · 対数目盛 · 1目盛あたり10倍",
  );
  const rowFor = (p: Point): Row =>
    rows.find((r) => r.point.id === p.id) ?? { key: p.id, point: p, mapping: null, score: null };
  // A card appears only once both a plan and a model have been picked.
  const add = (model: string) => {
    const ids =
      model === ALL_MODELS ? options.plans.get(plan)!.map((p) => p.id) : [model];
    onChange([...state.cards, ...ids.filter((id) => !state.cards.includes(id))]);
    setPlan("");
  };
  const remove = (ids: string[]) => onChange(state.cards.filter((id) => !ids.includes(id)));

  // Drag to reorder: the grabbed card follows the pointer, the others slide
  // aside (FLIP), and the order is saved on release.
  const byKey = new Map(groups.map((g) => [g.key, g]));
  const [order, setOrder] = useState<string[] | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [focusGrip, setFocusGrip] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  /** Layout slot of every card (offsets ignore transforms), from the last render. */
  const slots = useRef(new Map<string, { x: number; y: number }>());
  const drag = useRef<{ key: string; grabX: number; grabY: number; px: number; py: number; dx: number; dy: number } | null>(null);
  const shown = order ? order.flatMap((k) => byKey.get(k) ?? []) : groups;
  const commit = (keys: string[]) =>
    onChange(keys.flatMap((k) => byKey.get(k)?.points.map((p) => p.id) ?? []));
  const commitRef = useRef(commit);
  commitRef.current = commit;
  const cardEl = (key: string) =>
    gridRef.current?.querySelector<HTMLElement>(`[data-card="${CSS.escape(key)}"]`) ?? null;
  const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Keep the grabbed card under the pointer, wherever its slot is now.
  const follow = () => {
    const d = drag.current,
      grid = gridRef.current,
      el = d && cardEl(d.key);
    if (!d || !grid || !el) return;
    const g = grid.getBoundingClientRect();
    d.dx = d.px - d.grabX - (g.left + el.offsetLeft);
    d.dy = d.py - d.grabY - (g.top + el.offsetTop);
    el.style.transform = `translate(${d.dx}px, ${d.dy}px) scale(1.02)`;
  };
  useLayoutEffect(() => {
    const grid = gridRef.current;
    const next = new Map<string, { x: number; y: number }>();
    if (!grid) {
      slots.current = next;
      return;
    }
    const animate = !reducedMotion();
    for (const el of grid.querySelectorAll<HTMLElement>("[data-card]")) {
      const key = el.dataset.card!;
      const now = { x: el.offsetLeft, y: el.offsetTop };
      next.set(key, now);
      if (drag.current?.key === key) continue;
      const before = slots.current.get(key);
      if (!animate || !before || (before.x === now.x && before.y === now.y)) continue;
      // Start from where the card is drawn now, including any slide in flight.
      const t = getComputedStyle(el).transform;
      const m = t && t !== "none" ? new DOMMatrixReadOnly(t) : null;
      const dx = before.x + (m?.m41 ?? 0) - now.x,
        dy = before.y + (m?.m42 ?? 0) - now.y;
      el.getAnimations().forEach((a) => a.cancel());
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], {
        duration: 260,
        easing: "cubic-bezier(0.2, 0.7, 0.3, 1)",
      });
    }
    slots.current = next;
    follow();
  });
  const startDrag = (e: React.PointerEvent, key: string) => {
    const target = e.target as Element;
    if (e.button !== 0 || target.closest(".plan-card-remove")) return;
    // Touch drags only from the grip, so the rest of the card still scrolls the page.
    if (e.pointerType !== "mouse" && !target.closest(".plan-card-grip")) return;
    const card = cardEl(key);
    if (!card) return;
    e.preventDefault();
    const x0 = e.clientX,
      y0 = e.clientY;
    const r = card.getBoundingClientRect();
    let keys = groups.map((g) => g.key);
    let active = false;
    // Window listeners: React moves the card's DOM node while reordering,
    // which would drop a pointer capture held by the card itself.
    const move = (ev: PointerEvent) => {
      if (!active) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
        active = true;
        card.getAnimations().forEach((a) => a.cancel());
        drag.current = { key, grabX: x0 - r.left, grabY: y0 - r.top, px: x0, py: y0, dx: 0, dy: 0 };
        setDragging(key);
        setOrder(keys);
      }
      const d = drag.current!;
      d.px = ev.clientX;
      d.py = ev.clientY;
      const box = scrollRef.current,
        grid = gridRef.current;
      if (!box || !grid) return;
      const b = box.getBoundingClientRect();
      if (ev.clientY < b.top + 48) box.scrollTop -= 14;
      else if (ev.clientY > b.bottom - 48) box.scrollTop += 14;
      follow();
      // Hit-test layout slots, not drawn positions, so sliding cards cannot flicker.
      const g = grid.getBoundingClientRect();
      const x = ev.clientX - g.left,
        y = ev.clientY - g.top;
      const over = [...slots.current].find(
        ([k, s]) => k !== key && x >= s.x && x <= s.x + card.offsetWidth && y >= s.y && y <= s.y + card.offsetHeight,
      )?.[0];
      if (!over) return;
      const next = keys.filter((k) => k !== key);
      next.splice(keys.indexOf(over), 0, key);
      keys = next;
      setOrder(next);
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      if (!active) return;
      const d = drag.current!;
      drag.current = null;
      commitRef.current(keys);
      setOrder(null);
      // Settle the card from the pointer into its slot.
      const el = cardEl(key);
      if (!el) return setDragging(null);
      el.style.transform = "";
      if (reducedMotion()) return setDragging(null);
      el.animate(
        [{ transform: `translate(${d.dx}px, ${d.dy}px) scale(1.02)` }, { transform: "none" }],
        { duration: 220, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" },
      );
      // A timer, not onfinish: hidden tabs never finish animations.
      setTimeout(() => setDragging(null), 220);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };
  const nudge = (key: string, by: number) => {
    const keys = groups.map((g) => g.key);
    const from = keys.indexOf(key),
      to = Math.min(keys.length - 1, Math.max(0, from + by));
    if (from === to) return;
    keys.splice(from, 1);
    keys.splice(to, 0, key);
    setFocusGrip(key);
    commit(keys);
  };
  // Moving a card re-inserts its node, which drops keyboard focus; restore it.
  useEffect(() => {
    if (!focusGrip) return;
    scrollRef.current
      ?.querySelector<HTMLElement>(`[data-card="${CSS.escape(focusGrip)}"] .plan-card-grip`)
      ?.focus();
    setFocusGrip(null);
  }, [focusGrip, state.cards]);

  return (
    <section className="web-ranking" aria-label={t("Monthly allowance cards", "月额度卡片", "月間上限カード")}>
      <div className="card-picker">
        <span className="card-picker-label">{t("Add a card", "添加卡片", "カードを追加")}</span>
        <PlanModelPicker
          options={options}
          plan={plan}
          model=""
          lang={lang}
          allowAll
          onPlan={setPlan}
          onModel={add}
        />
        {chosen.length > 0 && (
          <button className="card-picker-clear" onClick={() => onChange([])}>
            {t("Clear cards", "清空卡片", "カードをクリア")}
          </button>
        )}
      </div>
      <div
        className={`ranking-scroll plan-cards-scroll${dragging ? " is-sorting" : ""}`}
        ref={scrollRef}
        tabIndex={0}
        role="region"
        aria-label={t("Allowance cards by plan, scrollable", "按套餐分组的月额度卡片，可滚动", "プラン別の月間上限カード（スクロール可能）")}
      >
        {groups.length ? (
          <div className="plan-cards" ref={gridRef}>
            {shown.map(({ key, points: models }) => {
              const p = models[0];
              const fill = dotColors(color(p), dark).fill;
              const faded = highlight !== null && p.channel !== highlight;
              return (
                <article
                  key={key}
                  data-card={key}
                  className={`plan-card${faded ? " is-faded" : ""}${dragging === key ? " is-dragging" : ""}`}
                >
                  <header onPointerDown={(e) => startDrag(e, key)}>
                    <span className="plan-card-channel">
                      <i style={{ background: fill }} />
                      {p.channel}
                    </span>
                    <h3>{displayPlan(p.plan, state.lang)}</h3>
                    <p className="plan-card-fee">
                      {price(p.price_usd)}
                      {t("/mo", "/月", "/月")}
                      {p.local_price && <small> · {p.local_price}</small>}
                    </p>
                    <button
                      className="icon-button plan-card-grip"
                      aria-label={t(
                        `Reorder ${displayPlan(p.plan, state.lang)}; arrow keys move it`,
                        `拖动排序 ${displayPlan(p.plan, state.lang)}，方向键移动`,
                        `${displayPlan(p.plan, state.lang)} を並べ替え（矢印キーで移動）`,
                      )}
                      title={t("Drag to reorder", "拖动排序", "ドラッグで並べ替え")}
                      onKeyDown={(e) => {
                        const by =
                          e.key === "ArrowLeft" || e.key === "ArrowUp"
                            ? -1
                            : e.key === "ArrowRight" || e.key === "ArrowDown"
                              ? 1
                              : 0;
                        if (!by) return;
                        e.preventDefault();
                        nudge(key, by);
                      }}
                    >
                      <DotsSixVertical size={16} weight="bold" />
                    </button>
                    <button
                      className="icon-button plan-card-remove"
                      aria-label={t(
                        `Remove the ${displayPlan(p.plan, state.lang)} card`,
                        `移除 ${displayPlan(p.plan, state.lang)} 卡片`,
                        `${displayPlan(p.plan, state.lang)} のカードを削除`,
                      )}
                      title={t("Remove card", "移除卡片", "カードを削除")}
                      onClick={() => remove(models.map((m) => m.id))}
                    >
                      <X size={15} />
                    </button>
                  </header>
                  <p className="plan-card-caption">{caption}</p>
                  <ul>
                    {models.map((m) => (
                      <li key={m.id} className="plan-card-item">
                        <button
                          className="plan-card-row"
                          title={`${m.model_display} · ${price(m.real_usd_per_mtok)} / MTok`}
                          onClick={() => onSelect([rowFor(m)])}
                        >
                          <ProviderLogo provider={manufacturer(m.vendor)} size={22} />
                          <span className="plan-card-model">{m.model_display}</span>
                          <span
                            className="plan-card-bar"
                            aria-hidden="true"
                            style={{ "--decade": `${100 / decades}%` } as React.CSSProperties}
                          >
                            <span
                              style={{
                                width: `${barWidth(m.monthly_yi ?? 0, axis)}%`,
                                background: fill,
                              }}
                            />
                          </span>
                          <span className="plan-card-value">{allowance(m, state.lang)}</span>
                        </button>
                        <button
                          className="icon-button plan-card-row-remove"
                          aria-label={t(`Remove ${m.model_display}`, `移除 ${m.model_display}`, `${m.model_display} を削除`)}
                          onClick={() => remove([m.id])}
                        >
                          <X size={13} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="empty picker-empty">
            <h3>{t("No cards yet", "还没有卡片", "カードがまだありません")}</h3>
            <p>
              {t(
                "Choose a plan, then a model above to show its card.",
                "在上方先选套餐，再选模型，选好后显示卡片。",
                "上でプランとモデルを順に選ぶとカードが表示されます。",
              )}
            </p>
          </div>
        )}
      </div>
      <ResizeHandle
        target={scrollRef}
        label={t("Drag to resize the list · double-click to reset", "拖动调整列表高度，双击恢复", "ドラッグでリストの高さを調整・ダブルクリックでリセット")}
      />
    </section>
  );
}
