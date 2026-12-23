import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowsLeftRight, CaretDown, Check, LinkSimple, MagnifyingGlass, X } from "@phosphor-icons/react";
import { readPair, searchModels, type CatalogModel } from "./comparisons";
import { customComparePath, modelPagePath } from "./pageLinks";
import { unpackData } from "./loadData";
import { tr } from "./domain";
import { ComparisonResults } from "./ComparisonResults";
import { installTranslationGuard } from "./translationGuard";
import type { Lang, SiteData } from "./types";
import "./compare.css";

installTranslationGuard(Node.prototype);
const container = document.getElementById("model-comparison")!;
const lang = container.dataset.lang as Lang;
const t = (en: string, zh: string, ja: string) => tr(lang, en, zh, ja);
const title = document.title;
type Pair = [string, string];

function ModelPicker({ catalog, exclude, current, label, select, close }: {
  catalog: CatalogModel[];
  exclude: string;
  current: string;
  label: string;
  select: (id: string) => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const matches = searchModels(catalog, query, exclude);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    el.querySelector("input")!.focus();
    return () => el.close();
  }, []);
  useEffect(() => {
    document.getElementById("option-" + active)?.scrollIntoView({ block: "nearest" });
  }, [active, query]);

  const placeholder = t("Search by name, ID or maker", "搜索模型名称、ID 或厂商", "モデル名・ID・開発元で検索");
  return <dialog className="model-picker" ref={dialog} aria-label={label} onCancel={close}
    onClick={event => { if (event.target === dialog.current) close(); }}>
    <div>
      <header><strong>{label}</strong><button aria-label={t("Close", "关闭", "閉じる")} onClick={close}><X size={18}/></button></header>
      <label>
        <MagnifyingGlass size={20}/>
        <input role="combobox" aria-label={placeholder} placeholder={placeholder} value={query} autoComplete="off"
          aria-controls="model-options" aria-expanded="true" aria-autocomplete="list"
          aria-activedescendant={matches.length ? "option-" + active : undefined}
          onChange={e => { setQuery(e.target.value); setActive(0); }}
          onKeyDown={e => {
            if (e.nativeEvent.isComposing || !matches.length) return;
            if (e.key === "Enter") select(matches[active].id);
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setActive((active + (e.key === "ArrowUp" ? -1 : 1) + matches.length) % matches.length);
            }
          }}/>
      </label>
      <div id="model-options" role="listbox" aria-label={label}>
        {matches.map((m, i) => <div key={m.id} id={"option-" + i} role="option"
          aria-selected={m.id === current} className={active === i ? "active" : ""}
          onMouseDown={e => e.preventDefault()} onClick={() => select(m.id)}>
          <span>{m.name}{m.id === current && <Check size={16}/>}</span>
          <small>{m.maker}</small>
        </div>)}
        {!matches.length && <p role="status">{t("No matches. Try another name.", "没有匹配项，请换个关键词。", "一致するモデルがありません。")}</p>}
      </div>
    </div>
  </dialog>;
}

function Compare({ data, catalog }: { data: SiteData; catalog: CatalogModel[] }) {
  const read = () => readPair(location.search, catalog);
  const [pair, setPair] = useState(read);
  const [editing, setEditing] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState("");
  const [a, b] = pair.map(id => catalog.find(m => m.id === id));
  const labels = [t("Choose model A", "选择模型 A", "モデル A を選択"), t("Choose model B", "选择模型 B", "モデル B を選択")];

  useEffect(() => {
    const restore = () => { setPair(read()); setEditing(null); };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [catalog]);
  useEffect(() => {
    setCopied(false);
    setManual("");
    document.title = a && b ? a.name + " vs " + b.name + " · " + title : title;
    document.querySelectorAll<HTMLAnchorElement>(".language-option[data-lang]").forEach(link => {
      link.href = customComparePath(link.dataset.lang as Lang, ...pair);
    });
  }, [pair, a, b]);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2200);
    return () => clearTimeout(timer);
  }, [copied]);

  function update(next: Pair) {
    setEditing(null);
    if (next[0] === pair[0] && next[1] === pair[1]) return;
    history.pushState(null, "", customComparePath(lang, ...next));
    setPair(next);
  }
  async function share() {
    const url = new URL(customComparePath(lang, ...pair), location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setManual(url);
    }
  }

  return <>
    <div className="pair-bar">
      {[a, b].map((model, index) => <button key={index} className="pair-choice" aria-haspopup="dialog"
        aria-label={labels[index] + (model ? " · " + model.name : "")} onClick={() => setEditing(index)}>
        <span><small>{index ? "B" : "A"} {model && " · " + model.maker}</small>
          <strong>{model?.name ?? labels[index]}</strong></span>
        <CaretDown size={18}/>
      </button>)}
      <button className="pair-swap" aria-label={t("Swap models", "交换模型", "モデルを入れ替え")}
        onClick={() => update([pair[1], pair[0]])}><ArrowsLeftRight size={18}/></button>
    </div>
    <div className="pair-tools">
      {[a, b].map(m => m && <a key={m.id} href={modelPagePath(m.id, lang)}>{m.name} ↗</a>)}
      {a && b && <button onClick={share} aria-live="polite"><LinkSimple size={16}/>
        {copied ? t("Copied", "已复制", "コピー済み") : t("Copy link", "复制链接", "リンクをコピー")}</button>}
    </div>
    {manual && <input readOnly className="pair-url" aria-label={t("Share link", "分享链接", "共有リンク")}
      value={manual} onFocus={e => e.target.select()} autoFocus/>}
    {a && b ? <ComparisonResults key={a.id + ":" + b.id} {...{ data, lang, a, b }}/> :
      <p role="status">{t("Select two different models to see the comparison.", "请选择两个不同的模型查看对比。", "異なる2つのモデルを選択してください。")}</p>}
    {editing !== null && <ModelPicker catalog={catalog} exclude={pair[1 - editing]} current={pair[editing]}
      label={labels[editing]} close={() => setEditing(null)}
      select={id => update(editing === 0 ? [id, pair[1]] : [pair[0], id])}/>}
  </>;
}

const root = createRoot(container);
async function load() {
  root.render(<p role="status">{t("Loading models…", "正在加载模型…", "モデルを読み込み中…")}</p>);
  try {
    const response = await fetch("/data/explorer.json");
    if (!response.ok) throw Error(String(response.status));
    const data = unpackData(await response.json());
    if (!data.models?.length) throw Error("Empty model catalog");
    const catalog = data.models.slice().sort((a, b) =>
      (b.releaseDate ?? "").localeCompare(a.releaseDate ?? "") || a.name.localeCompare(b.name));
    root.render(<Compare data={data} catalog={catalog}/>);
  } catch {
    root.render(<button onClick={load}>{t("Couldn’t load models. Retry", "模型加载失败，点击重试", "読み込み失敗。再試行")}</button>);
  }
}
void load();
