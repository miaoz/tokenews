import { createRoot } from "react-dom/client";
import { comparisonPath, publishedPair, readPair } from "./comparisons";
import { ComparisonTool } from "./ComparisonTool";
import { unpackData } from "./loadData";
import { tr } from "./domain";
import { installTranslationGuard } from "./translationGuard";
import type { Lang } from "./types";
import "./compare.css";

installTranslationGuard(Node.prototype);
const container = document.getElementById("model-comparison")!;
const lang = container.dataset.lang as Lang;
const retry = document.createElement("button");
retry.textContent = tr(lang, "Retry loading the selector", "重新加载模型选择器", "モデル選択を再読み込み");
retry.onclick = load;

async function load() {
  retry.remove();
  const published = publishedPair(location.pathname, lang, location.hash);
  // Resolve existing ?a=…&b=… bookmarks before downloading the catalog.
  if (!published) {
    const query = new URLSearchParams(location.search);
    const target = comparisonPath(lang, query.get("a") ?? "", query.get("b") ?? "");
    if (new URL(target, location.origin).pathname !== location.pathname) {
      location.replace(target);
      return;
    }
  }
  try {
    const response = await fetch("/data/compare.json");
    if (!response.ok) throw Error(String(response.status));
    const data = unpackData(await response.json());
    if (!data.models?.length) throw Error("Empty model catalog");
    data.models.sort((a, b) =>
      (b.releaseDate ?? "").localeCompare(a.releaseDate ?? "") || a.name.localeCompare(b.name));
    const initial = published ?? readPair(location.search, data.models);
    createRoot(container).render(<ComparisonTool data={data} lang={lang} initial={initial}/>);
  } catch {
    // Keep the server-rendered comparison readable when the network fails.
    container.before(retry);
  }
}
void load();
