import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  ChartBar,
  ChartScatter,
  Check,
  CheckSquare,
  CaretDown,
  Coins,
  DownloadSimple,
  FunnelSimple,
  Info,
  LinkSimple,
  MagnifyingGlass,
  SlidersHorizontal,
  Rows,
  SquaresFour,
  Stack,
  Table,
  X,
} from "@phosphor-icons/react";
import { ThemeContext, type Theme } from "./theme";
import BrandIcon from "./BrandIcon";
import Chart from "./Chart";
import LeaderboardCoverage from "./LeaderboardCoverage";
import TaskResults from "./TaskResults";
import CodingPlanWatch from "./CodingPlanWatch";
import { loadNotes, unpackData } from "./loadData";
import ResizeHandle from "./ResizeHandle";
import { useIncremental } from "./useIncremental";
import { BootSkeleton } from "./BootSkeleton";
import { REPO, SITE_NAME, SiteFooter, SiteHeader, TAGLINE } from "./SiteChrome";
import { makerPagePath, modelPagePath, pageMaker, planPagePath, providerPagePath } from "./pageLinks";
import ProviderLogo, { BrandMarks } from "./ProviderLogo";
import { feeBands } from "./domain";
import type { ChartHandle } from "./Chart";
import Modal from "./Modal";
import Method from "./Method";
import { ApiPriceDetails } from "./ApiPriceDetails";
import { apiPriceReference } from "./apiPrices";
import {
  loadCustomProviders,
  mergeCustomProviders,
  saveCustomProviders,
  type CustomProvider,
} from "./customProviders";
import type {
  FilterKey,
  Lang,
  Point,
  PointNotes,
  Row,
  SiteData,
  SiteNotes,
  State,
  View,
} from "./types";
import { dotColors, FALLBACK_COLOR } from "./palette";
import {
  accessLine,
  allowance,
  barAxis,
  color,
  colors,
  csv,
  dataDateLine,
  defaultState,
  displayPlan,
  filterKeys,
  groups,
  isThirdParty,
  manufacturer,
  number,
  options,
  pareto,
  price,
  priceExact,
  restore,
  rowsFor,
  safeUrl,
  serialize,
  tableRows,
  variantLabel,
  visiblePoints,
  isUnmetered,
  unmeteredNote,
  workloadLine,
  listPriceLine,
  metricLabel,
  effortLabel,
  firstUrl,
  htmlLang,
  mappingNoteLabel,
  tr,
} from "./domain";

const boardLabels: Record<string, string> = {
  aa_intelligence_index_v5_1_1: "AA Intelligence v5.1.1",
  aa_intelligence_index_v5_1: "AA Intelligence v5.1",
  aa_intelligence_index_v5_0_1: "AA Intelligence v5.0.1",
  aa_coding_agent_index_v2_0: "AA Coding Agent v2.0",
  aa_coding_agent_index_v2_1: "AA Coding Agent v2.1",
  terminal_bench_v4_1: "Terminal-Bench 4.1",
  terminal_bench_v4_0: "Terminal-Bench 4.0",
  aa_terminal_bench_v4_1: "Terminal-Bench 4.1 (AA)",
  aa_terminal_bench_v4_0: "Terminal-Bench 4.0 (AA)",
  arena_code_current: "Code Arena",
  arena_agent_mode_current: "Agent Arena",
  open_design_arena_current: "OpenDesign Arena",
  vals_vibe_code_v1_1_1: "Vibe Code Bench",
  vals_programbench_v1: "ProgramBench",
  deepswe_v1_1: "DeepSWE v1.1",
  arena_code: "Code Arena",
  arena_agent_mode: "Agent Arena",
  aa_intelligence_index: "AA Intelligence",
  aa_coding_agent_index: "AA Coding Agent",
  open_design_arena: "OpenDesign Arena",
  terminal_bench_4: "Terminal-Bench 4.0",
  aa_terminal_bench_4: "Terminal-Bench 4.0 (AA)",
  deepswe_1_1: "DeepSWE v1.1",
};
const boardZh: Record<string, string> = {
  aa_intelligence_index_v5_1_1: "AA 智力榜 v5.1.1",
  aa_intelligence_index_v5_1: "AA 智力榜 v5.1",
  aa_intelligence_index_v5_0_1: "AA 智力榜 v5.0.1",
  aa_coding_agent_index_v2_0: "AA 编程 Agent v2.0",
  aa_coding_agent_index_v2_1: "AA 编程 Agent v2.1",
  terminal_bench_v4_1: "Terminal-Bench 4.1 终端榜",
  terminal_bench_v4_0: "Terminal-Bench 4.0 终端榜",
  aa_terminal_bench_v4_1: "TB4.1（AA 实测）",
  aa_terminal_bench_v4_0: "TB4（AA 实测）",
  arena_code_current: "Code Arena · 网页开发",
  arena_agent_mode_current: "Agent Arena",
  open_design_arena_current: "OpenDesign 设计榜",
  vals_vibe_code_v1_1_1: "Vibe Code Bench · 应用开发",
  vals_programbench_v1: "ProgramBench · 程序重建",
  deepswe_v1_1: "DeepSWE v1.1",
  arena_code: "Code Arena · 网页开发",
  arena_agent_mode: "Agent Arena",
  aa_intelligence_index: "AA 智力榜",
  aa_coding_agent_index: "AA 编程 Agent",
  open_design_arena: "OpenDesign 设计榜",
  terminal_bench_4: "Terminal-Bench 4.0 终端榜",
  aa_terminal_bench_4: "TB4（AA 实测）",
  deepswe_1_1: "DeepSWE v1.1",
};
const boardJa: Record<string, string> = {
  aa_intelligence_index_v5_1_1: "AA 知能指数 v5.1.1",
  aa_intelligence_index_v5_1: "AA 知能指数 v5.1",
  aa_intelligence_index_v5_0_1: "AA 知能指数 v5.0.1",
  aa_coding_agent_index_v2_0: "AA コーディング Agent v2.0",
  aa_coding_agent_index_v2_1: "AA コーディング Agent v2.1",
  terminal_bench_v4_1: "Terminal-Bench 4.1",
  terminal_bench_v4_0: "Terminal-Bench 4.0",
  aa_terminal_bench_v4_1: "TB4.1（AA 実測）",
  aa_terminal_bench_v4_0: "TB4（AA 実測）",
  arena_code_current: "Code Arena · Web開発",
  arena_agent_mode_current: "Agent Arena",
  open_design_arena_current: "OpenDesign Arena",
  vals_vibe_code_v1_1_1: "Vibe Code Bench · アプリ開発",
  vals_programbench_v1: "ProgramBench · プログラム再構築",
  deepswe_v1_1: "DeepSWE v1.1",
  arena_code: "Code Arena · Web開発",
  arena_agent_mode: "Agent Arena",
  aa_intelligence_index: "AA 知能指数",
  aa_coding_agent_index: "AA コーディング Agent",
  open_design_arena: "OpenDesign Arena",
  terminal_bench_4: "Terminal-Bench 4.0",
  aa_terminal_bench_4: "TB4（AA 実測）",
  deepswe_1_1: "DeepSWE v1.1",
};
const filterLabels: Record<FilterKey, [string, string, string]> = {
  vendors: ["Model developer", "模型厂商", "モデル開発元"],
  channels: ["Access channel", "订阅渠道", "提供チャネル"],
  plans: ["Plan", "套餐", "プラン"],
  billing: ["Billing", "计费方式", "課金方式"],
  confidence: ["Quota confidence", "额度置信度", "上限信頼度"],
  harness: ["Agent harness", "Agent 框架", "Agent ハーネス"],
  effort: ["Reasoning effort", "推理强度", "推論強度"],
  modes: ["Service mode", "服务模式", "サービスモード"],
};
// Views and panels the first paint doesn't show load as separate chunks; the
// explorer prefetches them once it is idle so switching stays instant.
const loadRanking = () => import("./Ranking");
const loadAllowanceCards = () => import("./AllowanceCards");
const loadAllowanceCompare = () => import("./AllowanceCompare");
const loadProviderManager = () => import("./ProviderManager");
const Ranking = lazy(loadRanking);
const AllowanceCards = lazy(loadAllowanceCards);
const AllowanceCompare = lazy(loadAllowanceCompare);
const CustomProvidersPanel = lazy(loadProviderManager);
function prefetchLater() {
  void loadNotes().catch(() => {});
  for (const load of [loadRanking, loadAllowanceCards, loadAllowanceCompare, loadProviderManager])
    void load().catch(() => {});
}

function localLanguage() {
  try {
    return localStorage.getItem("pricing-language");
  } catch {
    return null;
  }
}
function saveLanguage(lang: Lang) {
  try {
    localStorage.setItem("pricing-language", lang);
  } catch {
    /* Storage is optional. */
  }
}
function storedTheme(): Theme | null {
  try {
    const value = localStorage.getItem("pricing-theme");
    return value === "dark" || value === "light" ? value : null;
  } catch {
    return null;
  }
}
function localTheme(): Theme {
  const stored = storedTheme();
  if (stored) return stored;
  return typeof matchMedia !== "undefined" &&
    matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}
function saveTheme(theme: Theme) {
  try {
    localStorage.setItem("pricing-theme", theme);
  } catch {
    /* Storage is optional. */
  }
}
function downloadText(content: string, filename: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function CheckBox({
  checked,
  mixed = false,
  onChange,
  label,
}: {
  checked: boolean;
  mixed?: boolean;
  onChange: () => void;
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = mixed;
  }, [mixed]);
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      onChange={onChange}
      aria-label={label}
    />
  );
}
/** Channel legend clamped to one line; a toggle reveals the wrapped rest. */
function OneLineLegend({
  label,
  signature,
  lang,
  trailing,
  children,
}: {
  label: string;
  signature: string;
  lang: Lang;
  trailing: React.ReactNode;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const items = [...el.children] as HTMLElement[];
      const top = items[0]?.offsetTop ?? 0;
      setHidden(items.filter((item) => item.offsetTop > top + 4).length);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [signature]);
  return (
    <div className={open ? "legend-row is-open" : "legend-row"}>
      <div ref={ref} className="legend" role="group" aria-label={label}>
        {children}
      </div>
      {hidden > 0 && (
        <button
          className="legend-more"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? tr(lang, "Less", "收起", "閉じる") : `+${hidden}`}
          <CaretDown size={11} />
        </button>
      )}
      {trailing}
    </div>
  );
}

export default function App() {
  const [data, setData] = useState<SiteData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [theme, setTheme] = useState<Theme>(localTheme);
  const [customProviders, setCustomProviders] = useState<CustomProvider[]>(
    loadCustomProviders,
  );
  const updateCustomProviders = (list: CustomProvider[]) => {
    const persisted = saveCustomProviders(list);
    setCustomProviders(list);
    return persisted;
  };
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#0f1113" : "#f5f3ed");
  }, [theme]);
  // Until the user picks a theme explicitly, follow the OS preference.
  useEffect(() => {
    if (typeof matchMedia === "undefined") return;
    const media = matchMedia("(prefers-color-scheme: dark)");
    const change = () => {
      if (!storedTheme()) setTheme(media.matches ? "dark" : "light");
    };
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    let cancelled = false;
    // index.html starts this request before the bundle arrives; reuse it.
    const early = (window as { __siteData?: Promise<unknown> }).__siteData;
    (early ?? fetch("/data/explorer.json").then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    }))
      .then((raw) => unpackData(raw as Parameters<typeof unpackData>[0]))
      .then((d) => {
        if (cancelled) return;
        setData(d);
        // Fetch the dialog notes and the other views once the explorer has painted.
        const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 200));
        idle(prefetchLater);
      })
      .catch((e) => !cancelled && setLoadError(String(e)));
    return () => {
      cancelled = true;
    };
  }, []);
  const hashLang = /[#&]lang=(en|zh|ja)\b/.exec(location.hash)?.[1];
  const storedBoot = localLanguage();
  const bootLang: Lang =
    hashLang === "en" || hashLang === "zh" || hashLang === "ja"
      ? hashLang
      : storedBoot === "zh" || storedBoot === "ja"
        ? storedBoot
        : "en";
  // User-defined relay providers merge into the published data before any
  // derivation runs, so every view, filter and export sees them natively.
  const merged = useMemo(
    () => (data ? mergeCustomProviders(data, customProviders) : null),
    [data, customProviders],
  );
  if (loadError)
    return (
      <main className="boot" role="alert">
        <BrandIcon size={32} />
        <h1>{tr(bootLang, "Data is unavailable", "数据暂时无法加载", "データを読み込めません")}</h1>
        <p>{loadError}</p>
        <div className="boot-actions">
          <button className="primary" onClick={() => location.reload()}>
            {tr(bootLang, "Try again", "重试", "再試行")}
          </button>
          <a href={REPO}>{tr(bootLang, "Open the source data", "打开源数据", "元データを開く")}</a>
        </div>
      </main>
    );
  if (!merged) return <BootSkeleton lang={bootLang} />;
  return (
    <ThemeContext.Provider value={theme}>
      <Explorer
        data={merged}
        theme={theme}
        customProviders={customProviders}
        onCustomProvidersChange={updateCustomProviders}
        onThemeChange={(next) => {
          saveTheme(next);
          document.documentElement.dataset.theme = next;
          setTheme(next);
        }}
      />
    </ThemeContext.Provider>
  );
}
function Explorer({
  data,
  theme,
  customProviders,
  onCustomProvidersChange,
  onThemeChange,
}: {
  data: SiteData;
  theme: Theme;
  customProviders: CustomProvider[];
  /** Returns false when browser storage rejected the write. */
  onCustomProvidersChange: (providers: CustomProvider[]) => boolean;
  onThemeChange: (theme: Theme) => void;
}) {
  const initial = useMemo(
    () => restore(location.hash, data, localLanguage()),
    [data],
  );
  const [state, setState] = useState<State>(initial.state);
  const [warning, setWarning] = useState(initial.warning);
  const [panel, setPanel] = useState<
    "models" | "filters" | "display" | "download" | "share" | "providers" | null
  >(null);
  const [detail, setDetail] = useState<Row[] | null>(null);
  const [modelSearch, setModelSearch] = useState("");
  const tableScroll = useRef<HTMLDivElement>(null);
  const [toast, setToast] = useState("");
  const chart = useRef<ChartHandle | null>(null);
  const lang = state.lang;
  const langIdx = lang === "zh" ? 1 : lang === "ja" ? 2 : 0;
  const t = (en: string, cn: string, ja: string) => tr(lang, en, cn, ja);
  const patch = (update: Partial<State>) =>
    setState((s) => ({ ...s, ...update }));
  useEffect(() => {
    document.documentElement.lang = htmlLang(state.lang);
    document.title = `${tr(
      state.lang,
      "AI Model Pricing & Directory",
      "AI 模型价格与目录",
      "AIモデル料金・ディレクトリ",
    )} | ${SITE_NAME}`;
    saveLanguage(state.lang);
  }, [state.lang]);
  useEffect(() => {
    // Debounced: typing in a search box must not flood the History API.
    const timer = setTimeout(() => {
      const hash = serialize(state);
      if (location.hash !== hash)
        history.replaceState(null, "", location.pathname + location.search + hash);
    }, 200);
    return () => clearTimeout(timer);
  }, [state]);
  useEffect(() => {
    const change = () => {
      const parsed = restore(location.hash, data, localLanguage());
      setState(parsed.state);
      setWarning(parsed.warning);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, [data]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(timer);
  }, [toast]);
  // Keyed on the fields each derivation reads, so typing in a search box does
  // not rebuild the rows (and with them the whole chart) on every keystroke.
  const {
    board, harness, effort, modes, configuration, view, selected,
    vendors, channels, plans, billing, confidence, feeBand,
  } = state;
  const rows = useMemo(
    () => rowsFor(data, state),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, board, harness, effort, modes, configuration, view, selected,
      vendors, channels, plans, billing, confidence, feeBand],
  );
  const shown = useMemo(
    () => tableRows(rows, state),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, state.query, state.sort, state.direction, state.lang],
  );
  const pts = useMemo(
    () => visiblePoints(data, state),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, view, selected, vendors, channels, plans, billing, confidence, feeBand],
  );
  const axis = useMemo(() => barAxis(data, view), [data, view]);
  const allowancePoints = useMemo(
    () => data.points.filter((p) => p.billing !== "metered" && p.monthly_yi !== null),
    [data],
  );
  // Only slots with both a plan and a model count as compared items.
  const completeCompare = state.compare.filter((v) =>
    allowancePoints.some((p) => p.id === v),
  ).length;
  const gs = useMemo(() => groups(rows), [rows]);
  const front = useMemo(() => pareto(gs), [gs]);
  const frontRows = useMemo(
    () => new Set(front.flatMap((g) => g.rows.map((r) => r.key))),
    [front],
  );
  const [highlight, setHighlight] = useState<string | null>(null);
  // Legend counts ignore the channel filter itself, so every channel stays
  // listed (and clickable) while one or more are isolated.
  const legendCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of visiblePoints(data, { ...state, channels: [] }))
      counts.set(p.channel, (counts.get(p.channel) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, view, selected, vendors, plans, billing, confidence, feeBand]);
  const opts = useMemo(() => options(data), [data]);
  const selectedIds = useMemo(
    () => new Set(state.selected ?? data.points.map((p) => p.id)),
    [state.selected, data],
  );
  const models = useMemo(() => {
    const map = new Map<string, Point[]>();
    for (const p of data.points)
      map.set(p.model, [...(map.get(p.model) || []), p]);
    return [...map].sort((a, b) =>
      a[1][0].model_display.localeCompare(b[1][0].model_display),
    );
  }, [data]);
  const noScore = useMemo(() => {
    const scored = new Set(rows.filter((r) => r.score !== null).map((r) => r.point.id));
    return pts.filter((p) => !scored.has(p.id));
  }, [rows, pts]);
  const activeFilters = filterKeys.flatMap((k) =>
    state[k].map((v) => ({ k, v })),
  );
  const changeSelection = (ids: string[], checked: boolean) => {
    const next = new Set(selectedIds);
    for (const id of ids) checked ? next.add(id) : next.delete(id);
    patch({ selected: next.size === data.points.length ? null : [...next] });
  };
  const toggleFilter = (k: FilterKey, v: string) =>
    patch({
      [k]: state[k].includes(v)
        ? state[k].filter((x) => x !== v)
        : [...state[k], v],
    });
  const reset = () => {
    setState({
      ...defaultState(),
      lang: state.lang,
      view: state.view,
      board: state.board,
      layout: state.layout,
      compare: state.compare,
      cards: state.cards,
    });
    setWarning(false);
  };
  const filterValue = (v: string, key?: FilterKey) =>
    key === "effort" && v !== "unknown"
      ? (effortLabel(v, state.lang) ?? v)
      : v === "unknown"
      ? t("Unknown / unreported", "未知 / 未报告", "不明 / 未報告")
      : v === "subscription"
        ? t("Subscription", "订阅", "サブスクリプション")
        : v === "metered"
          ? t("Metered API", "按量 API", "従量課金 API")
          : v === "high"
            ? t("High", "高", "高")
            : v === "medium"
              ? t("Medium", "中", "中")
              : v === "low"
                ? t("Low", "低", "低")
                : displayPlan(v, state.lang);
  // Built from state, not location.href: the hash is written on a debounce.
  const shareUrl = location.origin + location.pathname + location.search + serialize(state);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setToast(
        t(
          "Link copied. Your current view and filters are included.",
          "已复制链接，包含当前视图和筛选。",
          "リンクをコピーしました（現在の表示とフィルターを含みます）。",
        ),
      );
    } catch {
      setPanel("share");
    }
  };
  const tabs: {
    view: View;
    en: string;
    cn: string;
    ja: string;
    shortEn: string;
    shortCn: string;
    shortJa: string;
    hintEn: string;
    hintCn: string;
    hintJa: string;
  }[] = [
    {
      view: "pareto",
      en: "Price × capability",
      cn: "价格 × 能力",
      ja: "価格 × 性能",
      shortEn: "Capability",
      shortCn: "价格×能力",
      shortJa: "価格×性能",
      hintEn: "Scored models and the current frontier",
      hintCn: "全部有分模型与当前前沿",
      hintJa: "スコア付きモデルと現在のフロンティア",
    },
    {
      view: "price",
      en: "Real price",
      cn: "真实单价",
      ja: "実質単価",
      shortEn: "Price",
      shortCn: "真实单价",
      shortJa: "実質単価",
      hintEn: "Every subscription and API, cheapest first",
      hintCn: "全部订阅与 API，由低到高",
      hintJa: "すべてのサブスクリプションと API（安い順）",
    },
    {
      view: "allowance",
      en: "Monthly allowance",
      cn: "月额度",
      ja: "月間上限",
      shortEn: "Allowance",
      shortCn: "月额度",
      shortJa: "月間上限",
      hintEn: "Adopted subscription allowances",
      hintCn: "全部已采用订阅额度",
      hintJa: "採用済みサブスクリプションの月間上限",
    },
    {
      view: "table",
      en: "Full table",
      cn: "完整数据表",
      ja: "全データ表",
      shortEn: "Table",
      shortCn: "数据表",
      shortJa: "一覧表",
      hintEn: "Every plan, configuration and source",
      hintCn: "每个套餐、评测配置与来源",
      hintJa: "すべてのプラン・評価設定・出典",
    },
  ];
  const scored = state.view === "pareto" || state.view === "table";
  const [chartSlot, setChartSlot] = useState<HTMLDivElement | null>(null);
  const sort = (key: string) =>
    patch({
      sort: key,
      direction:
        state.sort === key && state.direction === "asc" ? "desc" : "asc",
    });
  const sortHead = (key: string, en: string, cn: string, ja: string, numeric = false) => (
    <th
      className={numeric ? "numeric" : undefined}
      aria-sort={
        state.sort === key
          ? state.direction === "asc"
            ? "ascending"
            : "descending"
          : "none"
      }
    >
      <button onClick={() => sort(key)}>
        {t(en, cn, ja)}
        {state.sort === key ? (
          state.direction === "asc" ? (
            <ArrowUp size={12} />
          ) : (
            <ArrowDown size={12} />
          )
        ) : (
          <CaretDown size={11} className="faint" />
        )}
      </button>
    </th>
  );
  const rowSignature = shown.map((row) => row.key).join("|");
  useEffect(() => {
    if (tableScroll.current) tableScroll.current.scrollTop = 0;
  }, [rowSignature]);
  const { limit: tableLimit, sentinel: tableSentinel } = useIncremental(
    shown.length,
    rowSignature,
    tableScroll,
  );
  const boardInfo = data.boards[state.board];
  const boardIds = data.currentBoards ?? Object.keys(data.boards);
  const boardTitle = (id: string) => (lang === "zh" ? boardZh : lang === "ja" ? boardJa : boardLabels)[id] || data.boards[id].name;
  const boardVersion = boardInfo.name.match(/\bv\d+(?:\.\d+)+/)?.[0];
  return (
    <>
      <a className="skip-link" href="#workspace">
        {t("Skip to the data", "跳到数据", "データへスキップ")}
      </a>
      <SiteHeader
        lang={state.lang}
        current={state.view === "method" ? null : "explore"}
        onExplore={() => patch({ view: "pareto" })}
        onThemeToggle={() => onThemeChange(theme === "dark" ? "light" : "dark")}
        onLanguage={(next) => patch({ lang: next })}
      />
      <main className="page" id="main">
        {warning && (
          <div className="notice" role="status">
            <Info size={18} />
            {t(
              "Some saved settings are no longer available and were ignored. Review the selection below.",
              "部分分享设置已失效并被忽略，请检查当前选择。",
              "保存された一部の設定は無効になったため無視されました。現在の選択をご確認ください。",
            )}
            <button
              className="icon-button"
              aria-label={t("Dismiss", "关闭", "閉じる")}
              onClick={() => setWarning(false)}
            >
              <X />
            </button>
          </div>
        )}
        {state.view === "method" ? (
          <Method
            data={data}
            lang={state.lang}
            onBack={() => patch({ view: "pareto" })}
          />
        ) : (
          <>
            <section className="intro">
              <div className="intro-copy">
                <p className="kicker">{t("Explorer · real price × capability", "数据探索 · 真实单价 × 能力", "エクスプローラー · 実質単価 × 性能")}</p>
                <h1>{TAGLINE[state.lang]}</h1>
                <p className="lede">
                  {t(
                    "Every model's real price per token, every maker's lineup and what each product includes: monthly fee ÷ the tokens you can actually use, set against independent leaderboards.",
                    "每个模型的真实单价、每家厂商的全部模型、每个产品包含什么：按「月费 ÷ 每月实际可用 token」计算，对照独立榜单的能力分数。",
                    "各モデルの実質単価、開発元の全モデル一覧、各プランの収録内容を「月額料金 ÷ 月間の実質利用可能トークン数」で算出し、独立リーダーボードと照合して比較できます。",
                  )}
                </p>
              </div>
              <dl className="intro-stats">
                <div>
                  <dt>{t("Plan × model points", "套餐 × 模型", "プラン × モデル")}</dt>
                  <dd>{data.points.length}</dd>
                </div>
                <div>
                  <dt>{t("Leaderboards", "独立榜单", "リーダーボード")}</dt>
                  <dd>{Object.keys(data.boards).length}</dd>
                </div>
                <div>
                  <dt>{t("Last updated", "最近更新", "最終更新日")}</dt>
                  <dd>{data.siteUpdatedAt ? <time dateTime={data.siteUpdatedAt}>{data.siteUpdatedAt}</time> : "—"}</dd>
                </div>
              </dl>
            </section>
            <section
              className="workspace"
              id="workspace"
              tabIndex={-1}
              aria-label={t("Data explorer", "数据浏览器", "データエクスプローラー")}
            >
              <div className="workspace-top">
                <div className="view-tabs" role="group" aria-label={t("Data views", "数据视图", "表示切り替え")}>
                  {tabs.map((tab) => (
                    <button
                      key={tab.view}
                      className={state.view === tab.view ? "view-tab active" : "view-tab"}
                      aria-pressed={state.view === tab.view}
                      title={t(tab.hintEn, tab.hintCn, tab.hintJa)}
                      onClick={() => patch({ view: tab.view })}
                    >
                      {tab.view === "pareto" ? (
                        <ChartScatter size={16} />
                      ) : tab.view === "price" ? (
                        <Coins size={16} />
                      ) : tab.view === "allowance" ? (
                        <ChartBar size={16} />
                      ) : (
                        <Table size={16} />
                      )}
                      <span className="tab-long">{t(tab.en, tab.cn, tab.ja)}</span>
                      <span className="tab-short" aria-hidden="true">
                        {t(tab.shortEn, tab.shortCn, tab.shortJa)}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="chart-actions">
                  <button
                    className="icon-button"
                    title={t("Copy a link to this view", "复制当前视图链接", "この表示へのリンクをコピー")}
                    aria-label={t("Copy a link to this view", "复制当前视图链接", "この表示へのリンクをコピー")}
                    onClick={() => void copy()}
                  >
                    <LinkSimple size={18} />
                  </button>
                  <button
                    className="icon-button"
                    title={t("Download", "下载", "ダウンロード")}
                    aria-label={t("Download", "下载", "ダウンロード")}
                    onClick={() => setPanel("download")}
                  >
                    <DownloadSimple size={18} />
                  </button>
                  {state.view === "pareto" && (
                    <button
                      className="icon-button"
                      title={t("Chart settings", "图表设置", "グラフ設定")}
                      aria-label={t("Chart settings", "图表设置", "グラフ設定")}
                      onClick={() => setPanel("display")}
                    >
                      <SlidersHorizontal size={18} />
                    </button>
                  )}
                </div>
              </div>
              {scored && (
                <select className="board-picker" aria-label={t("Leaderboard", "选择榜单", "リーダーボード選択")}
                  value={state.board} onChange={event=>patch({board:event.target.value})}>
                  {boardIds.map(id=><option key={id} value={id}>{boardTitle(id)}</option>)}
                </select>
              )}
              {scored && (
                <div className="board-tabs" role="group" aria-label={t("Leaderboards", "榜单", "リーダーボード")}>
                  {boardIds.map((id) => (
                    <button
                      key={id}
                      className={state.board === id ? "board-tab selected" : "board-tab"}
                      aria-pressed={state.board === id}
                      onClick={() => patch({ board: id })}
                    >
                      {boardTitle(id)}
                    </button>
                  ))}
                </div>
              )}
              <p className="view-context">
                {scored ? (
                  <>
                    <span>
                      {metricLabel(boardInfo.metric, state.lang)}
                      {boardVersion ? ` ${boardVersion}` : ""}
                      {state.board === "arena_code_current" ? t(" · WebDev Overall", " · 网页开发 Overall", " · WebDev Overall") : ""}
                    </span>
                    <span>
                      {t("Snapshot", "快照", "スナップショット")} {boardInfo.snapshot}
                    </span>
                    <a href={boardInfo.url} target="_blank" rel="noreferrer">
                      {t("Source", "来源", "出典")}
                      <ArrowUpRight size={12} />
                    </a>
                  </>
                ) : state.view === "price" ? (
                  <span>
                    {t(
                      "Monthly subscription fee ÷ usable tokens. Metered APIs use the project workload (Anthropic models price the input share as cache writes).",
                      "订阅月费 ÷ 可用 token；按量 API 采用项目统一负载（Anthropic 档以缓存写替代普通输入份额）。",
                      "月額料金 ÷ 利用可能トークン数。従量課金 API はプロジェクト標準負荷を使用（Anthropic 系は入力分をキャッシュ書き込み単価で計算）。",
                    )}
                  </span>
                ) : (
                  <span>
                    {t(
                      "Saturated use · all token types · subscription plans only",
                      "饱和使用 · 全口径 token · 仅订阅套餐",
                      "飽和利用前提 · 全トークン種別合算 · サブスクリプションのみ",
                    )}
                  </span>
                )}
              </p>
              <div className="toolbar">
                <button className="select-models" onClick={() => setPanel("models")}>
                  <CheckSquare size={17} />
                  <span>{t("Models & plans", "模型与套餐", "モデル・プラン")}</span>
                  <span className="count">
                    {selectedIds.size} / {data.points.length}
                  </span>
                  <CaretDown size={13} />
                </button>
                <button
                  className={activeFilters.length ? "filter-button has-filters" : "filter-button"}
                  onClick={() => setPanel("filters")}
                >
                  <FunnelSimple size={16} />
                  {t("Filters", "筛选", "フィルター")}
                  {activeFilters.length > 0 && <span className="count">{activeFilters.length}</span>}
                </button>
                {scored && (
                  <label
                    className="config-select"
                    title={t(
                      "Scores are reference mappings from public leaderboards, not measurements of each plan.",
                      "分数是公开榜单的参考映射，并非对各套餐的实测。",
                      "スコアは公開リーダーボードの参考対応であり、各プランの実測値ではありません。",
                    )}
                  >
                    <span className="sr-only">{t("Benchmark configurations", "评测配置", "評価設定")}</span>
                    <select
                      value={state.configuration}
                      onChange={(e) =>
                        patch({ configuration: e.target.value as State["configuration"] })
                      }
                    >
                      <option value="summary">
                        {t("Best score per model", "每个模型取最高分", "モデルごとの最高スコア")}
                      </option>
                      <option value="all">
                        {t("All configurations", "全部评测配置", "すべての評価設定")}
                      </option>
                    </select>
                  </label>
                )}
                {state.view === "allowance" && (
                  <div className="fee-bands" role="group" aria-label={t("Monthly subscription fee", "订阅月费分档", "月額料金帯")}>
                    <span className="fee-label">{t("Monthly fee", "月费", "月額")}</span>
                    <div className="segmented">
                      <button aria-pressed={state.feeBand === "all"} onClick={() => patch({ feeBand: "all" })}>
                        {t("All", "全部", "すべて")}
                      </button>
                      {feeBands.map((b) => {
                        const bandTitle =
                          lang === "zh"
                            ? b.labelZh
                            : lang === "ja"
                              ? b.id === "0-30"
                                ? "$0〜$30（$30含む）"
                                : b.id === "30-100"
                                  ? "$30超〜$100"
                                  : b.id === "100-300"
                                    ? "$100超〜$300"
                                    : b.labelEn
                              : b.labelEn;
                        return (
                          <button
                            key={b.id}
                            aria-pressed={state.feeBand === b.id}
                            title={bandTitle}
                            onClick={() => patch({ feeBand: b.id })}
                          >
                            {b.label}
                          </button>
                        );
                      })}
                    </div>
                    <span
                      className="fee-note"
                      tabIndex={0}
                      role="note"
                      title={t(
                        "USD per month · CNY plans use the project exchange rate. All includes plans over $300.",
                        "美元 / 月 · 人民币套餐按项目汇率折算；全部包含超过 $300 的套餐。",
                        "USD / 月 · 人民元プランはプロジェクト換算レートで換算。「すべて」には $300 超のプランも含まれます。",
                      )}
                      aria-label={t(
                        "USD per month · CNY plans use the project exchange rate. All includes plans over $300.",
                        "美元 / 月 · 人民币套餐按项目汇率折算；全部包含超过 $300 的套餐。",
                        "USD / 月 · 人民元プランはプロジェクト換算レートで換算。「すべて」には $300 超のプランも含まれます。",
                      )}
                    >
                      <Info size={15} />
                    </span>
                  </div>
                )}
                {state.view === "allowance" && (
                  <div className="layout-switch segmented" role="group" aria-label={t("Layout", "展示方式", "表示形式")}>
                    {(
                      [
                        ["list", <Rows size={15} />, "Ranking", "排行", "ランキング"],
                        ["cards", <SquaresFour size={15} />, "Cards", "卡片", "カード"],
                        ["compare", <Stack size={15} />, "Compare", "对比", "比較"],
                      ] as const
                    ).map(([layout, icon, en, cn, ja]) => (
                      <button
                        key={layout}
                        aria-pressed={state.layout === layout}
                        onClick={() => patch({ layout })}
                      >
                        {icon}
                        <span>{t(en, cn, ja)}</span>
                      </button>
                    ))}
                  </div>
                )}
                <span className="toolbar-space" />
                <div className="chart-tools-slot" ref={setChartSlot} />
                {state.view !== "pareto" && (
                  <label className="search toolbar-search">
                    <MagnifyingGlass size={16} />
                    <input
                      type="search"
                      aria-label={t("Search", "搜索", "検索")}
                      placeholder={t("Search model, plan or channel…", "搜索模型、套餐或渠道…", "モデル・プラン・チャネルを検索…")}
                      value={state.query}
                      onChange={(e) => patch({ query: e.target.value })}
                    />
                    {state.query && (
                      <button
                        className="icon-button"
                        onClick={() => patch({ query: "" })}
                        aria-label={t("Clear search", "清空搜索", "検索をクリア")}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </label>
                )}
                <span className="results-count">
                  {state.view === "pareto" ? (
                    <>
                      <b>{pts.length}</b> {t("points", "个数据点", "点")}
                    </>
                  ) : state.view === "allowance" && state.layout === "cards" ? (
                    <>
                      {t("Selected", "已选", "選択中")} <b>{state.cards.length}</b>{" "}
                      {t(state.cards.length === 1 ? "model" : "models", "个模型", "モデル")}
                    </>
                  ) : state.view === "allowance" && state.layout === "compare" ? (
                    <>
                      {t("Selected", "已选", "選択中")} <b>{completeCompare}</b>{" "}
                      {t(completeCompare === 1 ? "item" : "items", "项", "件")}
                    </>
                  ) : (
                    <>
                      <b>{shown.length}</b> {t("results", "条结果", "件")}
                    </>
                  )}
                </span>
              </div>
              {(activeFilters.length > 0 || state.selected !== null) && (
                <div className="chips">
                  {state.selected !== null && (
                    <button onClick={() => patch({ selected: null })}>
                      {selectedIds.size} {t("selected points", "已选数据点", "件選択中")}
                      <X size={12} />
                    </button>
                  )}
                  {activeFilters.map(({ k, v }) => (
                    <button key={k + v} onClick={() => toggleFilter(k, v)}>
                      {filterLabels[k][langIdx]}: {filterValue(v, k)}
                      <X size={12} />
                    </button>
                  ))}
                  <button className="clear-all" onClick={reset}>
                    {t("Reset all", "重置全部", "すべてリセット")}
                  </button>
                </div>
              )}
              <OneLineLegend
                label={t("Access channels", "订阅渠道", "提供チャネル")}
                signature={legendCounts.map(([c, n]) => c + n).join("|")}
                lang={state.lang}
                trailing={
                  state.view === "pareto" && state.frontier ? (
                    <span className="frontier-legend">
                      <i />
                      {t("Frontier of current selection", "当前筛选前沿", "現在の選択のフロンティア")}
                    </span>
                  ) : null
                }
              >
                {legendCounts.map(([c, n]) => {
                  const active = state.channels.includes(c);
                  const muted = state.channels.length > 0 && !active;
                  return (
                    <button
                      key={c}
                      className={`legend-item${active ? " active" : ""}${muted ? " muted" : ""}`}
                      aria-pressed={active}
                      title={
                        active
                          ? t(`Stop filtering by ${c}`, `取消只看 ${c}`, `${c} の絞り込みを解除`)
                          : t(`Show only ${c}`, `只看 ${c}`, `${c} のみ表示`)
                      }
                      onMouseEnter={() => setHighlight(c)}
                      onMouseLeave={() => setHighlight(null)}
                      onFocus={() => setHighlight(c)}
                      onBlur={() => setHighlight(null)}
                      onClick={() => {
                        setHighlight(null);
                        toggleFilter("channels", c);
                      }}
                    >
                      <i
                        style={{
                          background: dotColors(colors[c] ?? FALLBACK_COLOR, theme === "dark").fill,
                        }}
                      />
                      {c}
                      <span className="legend-count">{n}</span>
                    </button>
                  );
                })}
              </OneLineLegend>
              {(!pts.length || (state.view === "pareto" && !gs.length)) &&
              // The allowance card/compare pickers have their own empty states
              // and must stay reachable (and keep saved items) under filters
              // that match nothing.
              !(
                state.view === "allowance" &&
                (state.layout === "cards" || state.layout === "compare")
              ) ? (
                <div className="empty">
                  <ChartScatter size={35} />
                  <h3>{t("No points to plot", "没有可绘制的数据点", "プロット可能なデータ点がありません")}</h3>
                  <p>
                    {pts.length
                      ? t(
                          "These models have no matching score for this benchmark configuration. Their data is still in the table.",
                          "当前模型没有匹配的榜单配置分数，仍可在表格中查看。",
                          "選択中のモデルにはこの評価設定に一致するスコアがありません。全データ表では引き続き確認できます。",
                        )
                      : t(
                          "Try another selection or clear your filters.",
                          "请调整选择或清除筛选。",
                          "別の選択を試すか、フィルターを解除してください。",
                        )}
                  </p>
                  <button onClick={reset}>
                    {t("Reset selection", "恢复全部数据", "選択をリセット")}
                  </button>
                </div>
              ) : state.view === "table" ? null : state.view === "allowance" &&
                state.layout === "cards" ? (
                <Suspense fallback={null}>
                  <AllowanceCards
                    points={allowancePoints}
                    rows={rows}
                    state={state}
                    axis={axis}
                    highlight={highlight}
                    onChange={(cards) => patch({ cards })}
                    onSelect={setDetail}
                  />
                </Suspense>
              ) : state.view === "allowance" && state.layout === "compare" ? (
                <Suspense fallback={null}>
                  <AllowanceCompare
                    points={allowancePoints}
                    rows={rows}
                    state={state}
                    onChange={(compare) => patch({ compare })}
                    onSelect={setDetail}
                  />
                </Suspense>
              ) : state.view !== "pareto" ? (
                <Suspense fallback={null}>
                  <Ranking
                    rows={rows}
                    state={state}
                    axis={axis}
                    highlight={highlight}
                    onSelect={setDetail}
                    handle={chart}
                    onQuery={(query) => patch({ query })}
                  />
                </Suspense>
              ) : (
                <Chart
                  rows={rows}
                  state={state}
                  data={data}
                  theme={theme}
                  highlight={highlight}
                  onSelect={setDetail}
                  onSearch={(find, lock) => patch({ find, lock })}
                  handle={chart}
                  toolsSlot={chartSlot}
                />
              )}
              {state.view === "pareto" && <LeaderboardCoverage data={data} board={state.board} lang={state.lang} />}
              {state.view === "pareto" && state.board.startsWith("vals_") && (
                <TaskResults key={state.board} configs={data.configurations.filter(c=>c.board===state.board)} lang={state.lang} />
              )}
              {state.view === "pareto" && <CodingPlanWatch data={data} lang={state.lang} />}
              {state.view === "pareto" && (
                <div className="chart-foot">
                  {noScore.length > 0 ? (
                    <details className="unscored">
                      <summary>
                        {noScore.length} {t("points without a matching score", "个数据点缺少匹配分数", "件の一致スコアなしデータ点")}
                      </summary>
                      <p>
                        {t(
                          "No archived score matches this model and the current configuration filters. No score is inferred.",
                          "当前模型与配置筛选没有匹配的存档分数，不推算补分。",
                          "現在のモデルと設定フィルターに一致するアーカイブ済みスコアがありません。スコアの推測補完は行いません。",
                        )}
                      </p>
                      <div>
                        {noScore.map((p) => (
                          <button
                            key={p.id}
                            onClick={() => setDetail([{ key: p.id, point: p, mapping: null, score: null }])}
                          >
                            {p.model_display} · {displayPlan(p.plan, state.lang)}
                            <ArrowUpRight size={12} />
                          </button>
                        ))}
                      </div>
                    </details>
                  ) : (
                    <span />
                  )}
                  <span className="foot-stats">
                    {gs.length} {t("plotted coordinates", "绘制坐标", "件をプロット")} · {front.length}{" "}
                    {t("on the frontier", "前沿坐标", "件がフロンティア")}
                  </span>
                </div>
              )}
              {state.view === "table" && pts.length > 0 && (
                <div className="table-view">
                  <div
                    className="table-scroll"
                    ref={tableScroll}
                    role="region"
                    tabIndex={0}
                    aria-label={t("Scrollable data table", "可滚动数据明细表", "スクロール可能なデータ一覧表")}
                  >
                    <table>
                      <thead>
                        <tr>
                          <th className="row-number">#</th>
                          {sortHead("model", "Model", "模型", "モデル")}
                          {sortHead("plan", "Plan · channel", "套餐 · 渠道", "プラン · チャネル")}
                          {sortHead("price", "Real price / MTok", "真实单价 / MTok", "実質単価 / MTok", true)}
                          {sortHead("fee", "Monthly fee", "订阅月费", "月額料金", true)}
                          {sortHead("allowance", "Monthly tokens", "月 token", "月間トークン数", true)}
                          {sortHead("score", "Score", "分数", "スコア", true)}
                          <th>{t("Quota confidence", "额度置信度", "上限信頼度")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {shown.slice(0, tableLimit).map((r, i) => {
                          const config = r.mapping
                            ? [r.mapping.agent_harness, effortLabel(r.mapping.reasoning_effort, state.lang), r.mapping.service_mode]
                                .filter(Boolean)
                                .join(" · ")
                            : "";
                          return (
                            <tr
                              key={r.key}
                              onClick={() => setDetail([r])}
                              className={frontRows.has(r.key) ? "frontier-row" : undefined}
                            >
                              <td className="row-number">{i + 1}</td>
                              <td>
                                <button
                                  className="model-cell"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDetail([r]);
                                  }}
                                >
                                  <BrandMarks point={r.point} size={24} />
                                  <span>
                                    <strong>{r.point.model_display}</strong>
                                    {config && <small>{config}</small>}
                                  </span>
                                </button>
                              </td>
                              <td>
                                <strong className="plan-name">{displayPlan(r.point.plan, state.lang)}</strong>
                                <small className="channel-line">
                                  <i className="vendor-dot" style={{ background: dotColors(color(r.point), theme === "dark").fill }} />
                                  {accessLine(r.point)} · {filterValue(r.point.billing)}
                                </small>
                              </td>
                                <td className="numeric real-price">
                                {price(r.point.real_usd_per_mtok)}
                                {frontRows.has(r.key) && (
                                  <small className="frontier-tag">{t("Frontier", "前沿", "フロンティア")}</small>
                                )}
                              </td>
                              <td className="numeric">
                                {r.point.billing === "metered" ? "—" : price(r.point.price_usd)}
                                {r.point.currency === "CNY" && <small>¥{r.point.original_price}</small>}
                              </td>
                              <td className="numeric">{allowance(r.point, state.lang)}</td>
                              <td className="numeric">
                                {number(r.score, state.lang, 2)}
                                {r.mapping?.score_is_estimated && <small>{t("AA estimate", "AA 估计值", "AA 推計")}</small>}
                                {r.mapping?.score_is_preliminary && <small>{t("Preliminary", "初步成绩", "暫定")}</small>}
                                {r.mapping?.score_is_self_reported && <small>{t("vendor self-report", "厂商自报", "自社報告")}</small>}
                              </td>
                              <td>
                                <span className={`confidence ${r.point.confidence}`}>
                                  <i />
                                  {filterValue(r.point.confidence)}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                        {tableLimit < shown.length && (
                          <tr className="sentinel-row" aria-hidden="true">
                            <td colSpan={8}>
                              <span ref={(el) => void (tableSentinel.current = el)}>
                                {t("Loading more rows…", "正在加载更多行…", "さらに読み込み中…")}
                              </span>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                    {!shown.length && (
                      <div className="empty table-empty">
                        <h3>{t("No matching rows", "没有匹配的行", "一致する行がありません")}</h3>
                        <button onClick={() => patch({ query: "" })}>{t("Clear the search", "清除搜索", "検索をクリア")}</button>
                      </div>
                    )}
                  </div>
                  <ResizeHandle
                    target={tableScroll}
                    label={t("Drag to resize the table · double-click to reset", "拖动调整表格高度，双击恢复", "ドラッグでテーブルの高さを調整・ダブルクリックでリセット")}
                  />
                </div>
              )}
            </section>
            <aside className="method-note">
              <Info size={16} />
              <p>
                {t(
                  "A price floor at saturated use. All tokens count; a month is 4 weeks, except Kimi’s independent 5-week pool and Droid’s 2× weekly month. Model allowances within a plan are alternatives, not additive.",
                  "这是饱和使用时的价格下限。所有 token 均计入；默认月为 4 周，Kimi 独立月池为周池的 5 倍，Droid 月额度为周额度的 2 倍。同套餐不同模型额度不能相加。",
                  "飽和利用時の実質単価下限です。全トークン種別を合算し、1か月は標準 4 週間（Kimi の独立月間プールは週間枠の 5 倍、Droid の月間上限は週間の 2 倍）です。同一プラン内の各モデル上限は排他的で合算できません。",
                )}{" "}
                <button onClick={() => patch({ view: "method" })}>
                  {t("Read the methodology", "查看完整口径", "算出方法の詳細を見る")}
                  <span className="arrow" aria-hidden="true">→</span>
                </button>
              </p>
            </aside>
          </>
        )}
      </main>
      <SiteFooter lang={state.lang} onMethod={() => patch({ view: "method" })} />
      {toast && (
        <div className="toast" role="status">
          <Check size={18} />
          {toast}
        </div>
      )}
      {panel && (
        <Modal
          title={
            panel === "models"
              ? t("Choose models & plans", "选择模型与套餐", "モデルとプランを選択")
              : panel === "filters"
                ? t("Refine your view", "筛选数据", "データを絞り込む")
                : panel === "display"
                  ? t("Chart settings", "图表设置", "グラフ設定")
                  : panel === "share"
                    ? t("Share this view", "分享当前视图", "この表示を共有")
                    : panel === "providers"
                      ? t("My providers", "我的供应商", "カスタムプロバイダー")
                      : t("Take the data with you", "下载图表与数据", "グラフとデータをダウンロード")
          }
          onClose={() => setPanel(null)}
          wide={panel === "models" || panel === "filters" || panel === "providers"}
          closeLabel={t("Close", "关闭", "閉じる")}
        >
          {panel === "providers" && (
            <Suspense fallback={null}>
              <CustomProvidersPanel
                data={data}
                providers={customProviders}
                onChange={onCustomProvidersChange}
                lang={state.lang}
              />
            </Suspense>
          )}
          {panel === "models" && (
            <>
              <p className="panel-description">
                {t(
                  "Choose a model, then refine its access channels and plans. All selections update the chart and table together.",
                  "选择整个模型，或展开选择具体渠道和套餐。图表与表格同步更新。",
                  "モデル全体を選択するか、展開してチャネルとプランごとに絞り込めます。チャートと表は連動して更新されます。",
                )}
              </p>
              <label className="search">
                <MagnifyingGlass size={18} />
                <input
                  autoFocus
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  placeholder={t(
                    "Search any model, channel or plan…",
                    "搜索模型、渠道或套餐…",
                    "モデル・チャネル・プランを検索…",
                  )}
                  aria-label={t("Search model selection", "搜索模型选择", "モデル選択を検索")}
                />
              </label>
              <div className="selection-actions">
                <span>
                  {selectedIds.size} / {data.points.length}{" "}
                  {t("selected", "已选择", "件選択")}
                </span>
                <button onClick={() => patch({ selected: null })}>
                  {t("Select all", "全选", "すべて選択")}
                </button>
                <button onClick={() => patch({ selected: [] })}>
                  {t("Clear", "清空", "クリア")}
                </button>
                <button
                  onClick={() => {
                    patch({ selected: null });
                    setModelSearch("");
                  }}
                >
                  {t("Restore default", "恢复默认", "初期状態に戻す")}
                </button>
              </div>
              <div className="model-list">
                {models
                  .filter(([, points]) =>
                    points.some((p) =>
                      `${p.model_display} ${p.channel} ${displayPlan(p.plan, state.lang)}`
                        .toLowerCase()
                        .includes(modelSearch.toLowerCase()),
                    ),
                  )
                  .map(([id, points]) => {
                    const selected = points.filter((p) =>
                      selectedIds.has(p.id),
                    ).length;
                    return (
                      <details key={id} className="model-group">
                        <summary>
                          <span onClick={(e) => e.stopPropagation()}>
                            <CheckBox
                              checked={selected === points.length}
                              mixed={selected > 0 && selected < points.length}
                              onChange={() =>
                                changeSelection(
                                  points.map((p) => p.id),
                                  selected !== points.length,
                                )
                              }
                              label={points[0].model_display}
                            />
                          </span>
                          <span className="model-summary">
                            <strong className="model-with-logo">
                              <ProviderLogo provider={manufacturer(points[0].vendor)} />
                              {points[0].model_display}
                            </strong>
                            <small>
                              {manufacturer(points[0].vendor)} · {points.length}{" "}
                              {t("plans", "个套餐", "プラン")}
                            </small>
                          </span>
                          <span className="selection-fraction">
                            {selected}/{points.length}
                          </span>
                          <CaretDown size={14} />
                        </summary>
                        <div className="plan-options">
                          {[...new Set(points.map((p) => p.channel))].map(
                            (channel) => (
                              <div key={channel}>
                                <h4>{channel}</h4>
                                {points
                                  .filter((p) => p.channel === channel)
                                  .map((p) => (
                                    <label key={p.id}>
                                      <input
                                        type="checkbox"
                                        checked={selectedIds.has(p.id)}
                                        onChange={() =>
                                          changeSelection(
                                            [p.id],
                                            !selectedIds.has(p.id),
                                          )
                                        }
                                      />
                                      <span>
                                        {displayPlan(p.plan, state.lang)}
                                      </span>
                                      <small>
                                        {price(p.real_usd_per_mtok)} / MTok
                                      </small>
                                    </label>
                                  ))}
                              </div>
                            ),
                          )}
                        </div>
                      </details>
                    );
                  })}
              </div>
              <div className="panel-bottom">
                <button className="primary" onClick={() => setPanel(null)}>
                  {t("Show selection", "查看所选数据", "選択したデータを表示")}
                  <ArrowUpRight size={16} />
                </button>
              </div>
            </>
          )}
          {panel === "filters" && (
            <>
              <p className="panel-description">
                {t(
                  "Selections within a group are combined. Different groups narrow the results together. Configuration filters affect score references; unscored plans remain in the table.",
                  "同组条件取并集，不同组共同筛选。评测配置筛选影响分数参考，无匹配分数的套餐仍保留在表格中。",
                  "同じグループ内の条件は OR、異なるグループ間は AND で絞り込みます。評価設定フィルターはスコア参照に適用され、スコア未一致のプランも表には残ります。",
                )}
              </p>
              <div className="filter-grid">
                {filterKeys.map((k) => (
                  <fieldset key={k}>
                    <legend>
                      {filterLabels[k][langIdx]}{" "}
                      {state[k].length > 0 && (
                        <button onClick={() => patch({ [k]: [] })}>
                          {t("Clear", "清除", "クリア")}
                        </button>
                      )}
                    </legend>
                    <div className="filter-options">
                      {opts[k].map((v) => (
                        <label key={v}>
                          <input
                            type="checkbox"
                            checked={state[k].includes(v)}
                            onChange={() => toggleFilter(k, v)}
                          />
                          {filterValue(v, k)}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>
              <div className="panel-bottom">
                <button
                  onClick={() =>
                    patch(Object.fromEntries(filterKeys.map((k) => [k, []])))
                  }
                >
                  {t("Clear all filters", "清除全部筛选", "すべて解除")}
                </button>
                <button className="primary" onClick={() => setPanel(null)}>
                  {t("Show results", "查看结果", "結果を表示")} · {pts.length}
                </button>
              </div>
            </>
          )}
          {panel === "display" && (
            <div className="settings">
              <label>
                <span>
                  {t("Show frontier of current selection", "显示当前筛选前沿", "現在の選択のフロンティアを表示")}
                </span>
                <input
                  type="checkbox"
                  checked={state.frontier}
                  onChange={(e) => patch({ frontier: e.target.checked })}
                />
              </label>
              <label>
                <span>{t("Point labels", "数据点标签", "データ点のラベル")}</span>
                <select
                  value={state.labels}
                  onChange={(e) =>
                    patch({ labels: e.target.value as State["labels"] })
                  }
                >
                  <option value="frontier">
                    {t("Frontier only", "仅前沿", "フロンティアのみ")}
                  </option>
                  <option value="all">{t("All points", "全部数据点", "すべての点")}</option>
                  <option value="none">{t("None", "不显示", "非表示")}</option>
                </select>
              </label>
              <p className="panel-description">
                {t(
                  "These settings apply to the price–capability chart. All data remains visible regardless of label density. Drag to pan; double-click to reset the chart.",
                  "设置作用于价格 × 能力图。标签密度不改变数据集。拖动平移，双击恢复图表。",
                  "この設定は「価格 × 性能」グラフに適用されます。ラベル密度を変えてもデータセット自体は変わりません。ドラッグで移動、ダブルクリックで表示をリセットします。",
                )}
              </p>
            </div>
          )}
          {panel === "download" && (
            <div className="download-list">
              <h3>{t("Current selection", "当前选择", "現在の選択")}</h3>
              {(state.view === "price" || state.view === "allowance") && (
                <p className="panel-description">
                  {t(
                    "Ranking images include every filtered row, not only the rows on screen.",
                    "排名图片包含全部筛选行，不只是屏幕上可见的行。",
                    "ランキング画像には画面表示分だけでなく、絞り込み後の全行が含まれます。",
                  )}
                </p>
              )}
              {state.view !== "table" && (["png", "svg"] as const).map((format) => (
                <button
                  key={format}
                  disabled={!chart.current || state.view === "method"}
                  onClick={async () => {
                    try {
                      await chart.current?.download(format);
                      setToast(t("Chart exported.", "图表已导出。", "グラフを書き出しました。"));
                    } catch {
                      setToast(
                        t(
                          "Could not export the chart. Please try again.",
                          "图表导出失败，请重试。",
                          "グラフの書き出しに失敗しました。再試行してください。",
                        ),
                      );
                    }
                  }}
                >
                  <DownloadSimple />
                  {t("Chart", "图表", "グラフ")} · {format.toUpperCase()}
                  <ArrowUpRight />
                </button>
              ))}
              <button
                onClick={() =>
                  downloadText(
                    csv(shown, state.lang),
                    "tokenews-selection.csv",
                    "text/csv;charset=utf-8",
                  )
                }
              >
                <DownloadSimple />
                {t("Table", "表格", "表データ")} · CSV
                <ArrowUpRight />
              </button>
              <h3>{t("Original upstream snapshot", "原始上游快照", "上流オリジナルスナップショット")}</h3>
              <p>{t("Historical source values are preserved unchanged. Use the table CSV above for current reviewed prices.", "历史来源数值原样保留；当前已审核价格请下载上方表格 CSV。", "過去の出典データは変更せずそのまま保持しています。最新の検証済み価格は上の表データ CSV をご利用ください。")}</p>
              {[
                "adopted.csv",
                "points.csv",
                "points.json",
                "benchmark-configurations.json",
                "benchmark-points.json",
                "conventions.json",
              ].map((f) => (
                <a key={f} href={"/data/" + f} download>
                  <DownloadSimple />
                  {f}
                  <ArrowUpRight />
                </a>
              ))}
            </div>
          )}
          {panel === "share" && (
            <>
              <p>
                {t(
                  "Copy this link to restore the same view and filters.",
                  "复制链接即可恢复相同视图和筛选。",
                  "このリンクをコピーすると、現在の表示とフィルター条件をそのまま再現できます。",
                )}
              </p>
              <textarea
                className="share-url"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.target.select()}
                aria-label={t("Share link", "分享链接", "共有リンク")}
              />
            </>
          )}
        </Modal>
      )}
      {detail && (
        <Modal
          title={t("Behind the number", "数据背后的依据", "数値の算出根拠")}
          evidenceRows={detail}
          lang={state.lang}
          wide
          onClose={() => setDetail(null)}
          closeLabel={t("Close", "关闭", "閉じる")}
        >
          <Details rows={detail} data={data} lang={state.lang} />
        </Modal>
      )}
    </>
  );
}
/** Link to a static provider/model page, or plain text when none exists. */
function PageLink({
  href,
  title,
  children,
}: {
  href: string | null;
  title: string;
  children: string;
}) {
  return href ? (
    <a className="detail-page-link" href={href} title={title}>
      {children}
      <ArrowUpRight size={12} aria-hidden="true" />
    </a>
  ) : (
    <>{children}</>
  );
}
function Details({
  rows,
  data,
  lang,
}: {
  rows: Row[];
  data: SiteData;
  lang: Lang;
}) {
  const t = (en: string, cn: string, ja: string) => tr(lang, en, cn, ja);
  const points = [...new Map(rows.map((r) => [r.point.id, r.point])).values()];
  const [notes, setNotes] = useState<SiteNotes | null>(null);
  const [notesError, setNotesError] = useState(false);
  useEffect(() => {
    let cancelled = false;
    loadNotes()
      .then((n) => !cancelled && setNotes(n))
      .catch(() => !cancelled && setNotesError(true));
    return () => {
      cancelled = true;
    };
  }, []);
  // Custom-provider points carry their own notes; published ones come from
  // explorer-notes.json.
  const pointNotes = (p: Point): PointNotes | undefined =>
    p.evidence ? p : notes?.points[p.id];
  const notesPending = notesError
    ? t("Notes are unavailable right now.", "备注暂时无法加载。", "注記を現在読み込めません。")
    : t("Loading notes…", "正在加载备注…", "注記を読み込み中…");
  // Static pages exist only for published data, never for local custom providers.
  const pages = useMemo(() => {
    const published = data.points.filter((p) => !p.id.startsWith("custom::"));
    return {
      models: new Set(published.map((p) => p.model)),
      makers: new Set(published.map(pageMaker)),
      providers: new Set(published.map((p) => p.channel)),
      plans: new Set(published.map((p) => p.plan_id)),
    };
  }, [data]);
  return (
    <div className="details-content">
      {rows.length > 1 && (
        <p className="reference-note">
          {t(
            "This coordinate contains multiple plan/configuration references. Each is retained below.",
            "此坐标包含多个套餐或评测配置，以下逐一保留。",
            "この座標には複数のプラン／評価設定の参照が含まれており、以下にそれぞれ記載しています。",
          )}
        </p>
      )}
      {points.map((p) => (
        <article key={p.id}>
          <div className="detail-title">
            <BrandMarks point={p} />
            <h3>
              <PageLink
                href={pages.models.has(p.model) ? modelPagePath(p.model, lang) : null}
                title={t(
                  `${p.model_display}: all plans and prices`,
                  `${p.model_display}：全部套餐与价格`,
                  `${p.model_display}：全プランと価格`,
                )}
              >
                {p.model_display}
              </PageLink>
            </h3>
          </div>
          <p className="detail-sub">
            <i className="vendor-dot" style={{ background: color(p) }} />
            <PageLink
              href={pages.plans.has(p.plan_id) ? planPagePath(p.channel, p.plan_id, lang) : null}
              title={t(
                `${p.channel}: every plan and the models it includes`,
                `${p.channel}：各套餐及其包含的模型`,
                `${p.channel}：全プランと収録モデル`,
              )}
            >
              {displayPlan(p.plan, lang)}
            </PageLink>
            {" · "}
            {isThirdParty(p) && (
              <>
                <PageLink
                  href={pages.providers.has(p.channel) ? providerPagePath(p.channel, lang) : null}
                  title={t(`All ${p.channel} plans`, `${p.channel} 的全部套餐`, `${p.channel} の全プラン`)}
                >
                  {p.channel}
                </PageLink>
                {" | "}
              </>
            )}
            <PageLink
              href={pages.makers.has(pageMaker(p)) ? makerPagePath(pageMaker(p), lang) : null}
              title={t(
                `All ${manufacturer(p.vendor)} models`,
                `${manufacturer(p.vendor)} 的全部模型`,
                `${manufacturer(p.vendor)} の全モデル`,
              )}
            >
              {manufacturer(p.vendor)}
            </PageLink>
          </p>
          {dataDateLine(p, lang) !== "" && (
            <p className="detail-date">
              <small>{t("Data date", "数据日期", "データ基準日")}</small> {dataDateLine(p, lang)}
            </p>
          )}
          <div className="detail-metrics">
            <div>
              <small>{t("Real price / MTok", "真实单价 / MTok", "実質単価 / MTok")}</small>
              <strong>{priceExact(p.real_usd_per_mtok)}</strong>
            </div>
            <div>
              <small>{t("Monthly tokens", "月 token", "月間トークン数")}</small>
              <strong>{allowance(p, lang)}</strong>
            </div>
            <div>
              <small>{t("Quota confidence", "额度置信度", "上限信頼度")}</small>
              <strong>
                {(lang === "zh"
                  ? { high: "高", medium: "中", low: "低" }
                  : lang === "ja"
                    ? { high: "高", medium: "中", low: "低" }
                    : { high: "High", medium: "Medium", low: "Low" })[p.confidence] ?? p.confidence}
              </strong>
            </div>
          </div>
          <div className="formula">
            {p.billing === "metered" ? (
              p.workload === "anthropic" ? (
                t(
                  "Metered API · public token prices weighted by the Anthropic workload (input share at the 5-minute cache-write rate).",
                  "按量 API · 三段公开标价按 Anthropic 统一负载加权（普通输入份额按 5 分钟缓存写价计）。",
                  "従量課金 API · 公開単価を Anthropic 負荷で加重平均（新規入力分は 5 分キャッシュ書き込み単価）。",
                )
              ) : (
                t(
                  "Metered API · public token prices weighted by the project standard workload.",
                  "按量 API · 三段公开标价按项目标准负载加权。",
                  "従量課金 API · 公開単価をプロジェクト標準負荷で加重平均。",
                )
              )
            ) : isUnmetered(p) ? (
              <>
                {price(p.price_usd)} {t("/ month", "/ 月", "/ 月")} ÷{" "}
                {t("unbounded usage", "无界可用量", "利用上限なし")} → ≈$0 / MTok ·{" "}
                {unmeteredNote(p, lang)} ·{" "}
                {t(
                  "promotional price, not a permanent allowance",
                  "促销价，非永久口径",
                  "キャンペーン価格であり恒久的な基準ではありません",
                )}
              </>
            ) : (
              <>
                {price(p.price_usd)} {t("/ month", "/ 月", "/ 月")}
                {p.currency === "CNY" ? ` (¥${p.original_price})` : ""} ÷{" "}
                {number(p.monthly_tokens, lang, 0)} tokens × 1,000,000 ≈{" "}
                {priceExact(p.real_usd_per_mtok)} / MTok
              </>
            )}
          </div>
          {p.billing === "subscription" && !isUnmetered(p) && (
            <div className="basis">
              <small>{t("Quota basis", "额度口径", "上限の算出根拠")}</small>
              {p.workload ? (
                <p>{workloadLine(p, data.conventions, lang)}</p>
              ) : null}
              {p.list_price ? (
                <p>
                  {listPriceLine(p, lang)}
                  {p.list_blended_usd_per_mtok != null &&
                    t(
                      ` · standard-load blended ≈ ${price(p.list_blended_usd_per_mtok)}/MTok`,
                      `；标准负载加权 ≈ ${price(p.list_blended_usd_per_mtok)}/MTok`,
                      `・標準負荷加重平均 ≈ ${price(p.list_blended_usd_per_mtok)}/MTok`,
                    )}
                </p>
              ) : null}
            </div>
          )}
          {data.apiPrices && Object.hasOwn(data.apiPrices.models, p.model) && (
            <div className="basis">
              <small>{t("Current official API reference", "当前官方 API 参考价", "最新の公式 API 参考価格")}</small>
              <ApiPriceDetails reference={apiPriceReference(data, p.model)} lang={lang} />
            </div>
          )}
          <details className="evidence-fold">
            <summary>
              {(() => {
                const n = pointNotes(p);
                const hasJaNote = lang === "ja" && (!!p.source_ja || !!n?.note_ja || !!n?.decision_note_ja);
                return lang === "ja"
                  ? hasJaNote
                    ? "採用根拠・出典と理由"
                    : "採用根拠・出典と理由（中国語の原記録からの英訳）"
                  : t(
                      "Adoption evidence · source and rationale (translated from the Chinese record)",
                      "采用依据 · 原始来源文字",
                      "採用根拠・出典と理由",
                    );
              })()}
            </summary>
            <p className="original-text">
              {lang === "zh"
                ? p.source
                : lang === "ja"
                  ? (p.source_ja ?? p.source_en ?? p.source)
                  : (p.source_en ?? p.source)}
            </p>
            {(() => {
              const n = pointNotes(p);
              if (!n) return <p className="original-text">{notesPending}</p>;
              return (
                <>
                  {n.decision_note && (
                    <p className="original-text">
                      {lang === "zh"
                        ? n.decision_note
                        : lang === "ja"
                          ? (n.decision_note_ja ?? n.decision_note_en ?? n.decision_note)
                          : (n.decision_note_en ?? n.decision_note)}
                    </p>
                  )}
                  {n.note && n.note !== n.decision_note && (
                    <p className="original-text">
                      {lang === "zh"
                        ? n.note
                        : lang === "ja"
                          ? (n.note_ja ?? n.note_en ?? n.note)
                          : (n.note_en ?? n.note)}
                    </p>
                  )}
                </>
              );
            })()}
            <div className="source-links">
              {(pointNotes(p)?.evidence ?? []).map((e, i) => (
                <a key={i} href={safeUrl(e.url)} target="_blank" rel="noreferrer">
                  {e.label}
                  <ArrowUpRight size={13} />
                </a>
              ))}
              <a
                href={`${REPO}/tree/main/data/research`}
                target="_blank"
                rel="noreferrer"
              >
                {t("Browse the public evidence archive", "浏览公开证据存档", "公開証拠アーカイブを見る")}
                <ArrowUpRight size={13} />
              </a>
            </div>
          </details>
          <h4>{t("Benchmark references", "评测配置参考", "ベンチマーク参照設定")}</h4>
          {rows
            .filter((r) => r.point.id === p.id && r.mapping)
            .map((r) => {
              const m = r.mapping!;
              const srcText = lang === "zh" ? m.source : (m.source_en ?? m.source);
              const srcUrl = firstUrl(srcText ?? "");
              const srcAnnotation = srcUrl
                ? (srcText ?? "").split(srcUrl).slice(1).join("").trim()
                : srcText;
              const cn = notes?.configurations[m.configuration_id];
              const recordNote =
                lang === "zh"
                  ? cn?.record_note_zh
                  : lang === "ja"
                    ? (cn?.record_note_ja ?? cn?.record_note_en)
                    : cn?.record_note_en;
              return (
                <section className="configuration-detail" key={r.key}>
                  <strong>{variantLabel(m.variant, lang)}</strong>
                  <dl>
                    <dt>{t("Score", "分数", "スコア")}</dt>
                    <dd>{number(m.score, lang, 4)}{m.score_is_estimated ? t(" · AA estimate; independent evaluation pending", " · AA 估计值，独立评测待完成", " · AA 推計値（独立評価待ち）") : ""}{m.score_is_self_reported ? t(" · vendor self-report, not an official leaderboard run", " · 厂商自报成绩，非官方榜单数据", " · 開発元自己申告（公式リーダーボード計測外）") : ""}{m.score_is_preliminary ? t(" · preliminary", " · 初步成绩", " · 暫定スコア") : ""}</dd>
                    <dt>{t("Score interval", "分数区间", "スコア区間")}</dt>
                    <dd>
                      {m.score_low == null && m.score_high == null
                        ? "—"
                        : `${number(m.score_low, lang)} – ${number(m.score_high, lang)}`}
                    </dd>
                    <dt>{t("Harness / effort / mode", "框架 / 强度 / 模式", "ハーネス / 強度 / モード")}</dt>
                    <dd>
                      {m.agent_harness ?? "—"} / {effortLabel(m.reasoning_effort, lang) ?? "—"} /{" "}
                      {m.service_mode ?? "—"}
                    </dd>
                    <dt>{t("Mapping confidence", "映射置信度", "対応付け信頼度")}</dt>
                    <dd>
                      {(lang === "zh"
                        ? { high: "高", medium: "中", low: "低" }
                        : lang === "ja"
                          ? { high: "高", medium: "中", low: "低" }
                          : { high: "High", medium: "Medium", low: "Low" })[m.mapping_confidence] ??
                        m.mapping_confidence}
                    </dd>
                    <dt>
                      {t(
                        "Source task cost (mean / median)",
                        "来源任务成本（均值 / 中位数）",
                        "出典タスクコスト（平均 / 中央値）",
                      )}
                    </dt>
                    <dd>
                      {m.mean_cost_usd_per_task == null
                        ? "—"
                        : price(m.mean_cost_usd_per_task)}{" "}
                      /{" "}
                      {m.median_cost_usd_per_task == null
                        ? "—"
                        : price(m.median_cost_usd_per_task)}
                    </dd>
                  </dl>
                  <p>
                    {t(
                      "This is a reference mapping, not a benchmark of this subscription/API channel. Harness and quota-measurement effort alignment are unverified. Source task costs are not subscription task costs.",
                      "这是参考映射，并非该订阅/API 渠道的评测。产品框架和额度实测推理强度的对应关系未经验证。来源任务成本不等于订阅任务成本。",
                      "これは参考対応付けであり、このサブスクリプションや API チャネルのベンチマーク結果ではありません。ハーネスと上限測定時の推論強度の一致は未検証であり、出典タスクコストはサブスクリプションの実費ではありません。",
                    )}
                  </p>
                  <p className="original-text">{mappingNoteLabel(m.mapping_note, lang)}</p>
                  <a href={safeUrl(firstUrl(m.source) ?? m.source)} target="_blank" rel="noreferrer">
                    {data.boards[m.board]?.name ?? m.board}
                    <ArrowUpRight size={14} />
                  </a>
                  <details className="evidence-fold">
                    <summary>
                      {t("Score source · original record", "分数来源 · 原始记录", "スコア出典 · 元記録")}
                    </summary>
                    <dl>
                      <dt>{t("Source page", "来源页面", "出典ページ")}</dt>
                      <dd>
                        {srcUrl ? (
                          <a href={safeUrl(srcUrl)} target="_blank" rel="noreferrer">
                            {srcUrl}
                            <ArrowUpRight size={12} />
                          </a>
                        ) : null}
                        {srcAnnotation ? ` ${srcAnnotation}` : null}
                      </dd>
                      <dt>{t("Checked", "核对日期", "確認日")}</dt>
                      <dd>{m.checked_at}</dd>
                      <dt>{t("Board label", "榜单原名", "リーダーボード表記")}</dt>
                      <dd>{m.board_label}</dd>
                      <dt>{t("Archived snapshot", "存档快照", "アーカイブ")}</dt>
                      <dd>
                        {cn?.archive_url ? (
                          <a href={cn.archive_url} target="_blank" rel="noreferrer">
                            {cn.archive}
                            <ArrowUpRight size={12} />
                          </a>
                        ) : notes ? (
                          "—"
                        ) : (
                          notesPending
                        )}
                      </dd>
                      {recordNote ? (
                        <>
                          <dt>{t("Record note", "原始记录备注", "記録注記")}</dt>
                          <dd className="original-text">{recordNote}</dd>
                        </>
                      ) : null}
                    </dl>
                  </details>
                </section>
              );
            })}
          {!rows.some((r) => r.point.id === p.id && r.mapping) && (
            <p>
              {t(
                "No score matches the selected benchmark and configuration filters.",
                "所选榜单与配置筛选没有匹配分数。",
                "選択されたリーダーボードと評価設定のフィルターに一致するスコアがありません。",
              )}
            </p>
          )}
        </article>
      ))}
    </div>
  );
}
