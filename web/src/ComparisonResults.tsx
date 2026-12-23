import type { ReactNode } from "react";
import { apiPriceReference, apiPriceScope, formatApiAmount } from "./apiPrices";
import { compareModels, comparisonModel, sharedPlanKey, type CatalogModel } from "./comparisons";
import { allowance, dataDateLine, displayPlan, effortLabel, firstUrl, number, price, referenceTags, safeUrl, tr, unmeteredNote, variantLabel, workloadLine } from "./domain";
import { explorerPath, methodologyPath, modelPagePath, pageSlug, planPagePath } from "./pageLinks";
import type { Configuration, Lang, Point, SiteData } from "./types";

export function ComparisonResults({ data, lang, a, b }: {
  data: SiteData; lang: Lang; a: CatalogModel; b: CatalogModel;
}) {
  const t = (en: string, zh: string, ja: string) => tr(lang, en, zh, ja);
  const result = compareModels(comparisonModel(data, a), comparisonModel(data, b));
  const { boards, plans, comparablePlans } = result;
  const sides = [result.a, result.b];
  const api = sides.map(model => apiPriceReference(data, model.id));
  const shared = new Set(plans.map(row => sharedPlanKey(row.a)));
  const others = sides.map(m => m.points.filter(p => p.billing === "subscription" && !shared.has(sharedPlanKey(p))));
  const boardIds = [...new Set([...boards.map(r => r.board), ...sides.flatMap(m => m.benchmarks.map(x => x.board))])];

  const snapshots = sides[0].archived.flatMap(left => {
    const right = sides[1].archived.find(row => row.board === left.board);
    return right ? [{ board: left.board, runs: [left.best, right.best] }] : [];
  });
  const workloads = new Map(plans.flatMap(row => [row.a, row.b]).map(p => [p.workload, p]));
  const selection = sides.flatMap(model => model.points.map(p => "sel=" + encodeURIComponent(p.id))).join("&");

  function table(label: string, rows: ReactNode) {
    return <div className="table-wrap"><table aria-label={label}>
      <thead><tr><th scope="col">{label}</th>{sides.map(m => <th key={m.id} scope="col">{m.name}</th>)}</tr></thead>
      <tbody>{rows}</tbody>
    </table></div>;
  }

  function score(run: Configuration, higher: boolean) {
    const config = [run.agent_harness, effortLabel(run.reasoning_effort, lang), run.service_mode].filter(Boolean);
    const flags = [
      run.score_is_preliminary && t("Preliminary", "初步成绩", "暫定"),
      run.score_is_estimated && t("Estimated", "估算", "推定"),
      run.score_is_self_reported && t("Self-reported", "厂商自报", "自己申告"),
      run.fallback_enabled && (run.fallback_observed === true
        ? t("Fallback used", "已触发跨模型回退", "フォールバックあり")
        : run.fallback_observed === false ? t("Fallback enabled, unused", "启用回退，未触发", "フォールバック有効・未使用")
        : t("Fallback usage unknown", "回退情况未知", "フォールバック使用不明")),
      run.price_mapping_exclusion && t("No price mapping", "不关联价格", "価格連携なし"),
    ].filter(Boolean);
    return <>
      <strong className={higher ? "better" : ""}>{number(run.score, lang, 2)}</strong>
      {run.source_rank != null && <span> · #{run.source_rank}{run.source_total ? " / " + run.source_total : ""}</span>}
      <small><a href={safeUrl(run.archive_url ?? "") ?? safeUrl(firstUrl(run.source) ?? "")}>{variantLabel(run.board_label || run.variant, lang)}</a></small>
      {config.length > 0 && <small>{config.join(" · ")}</small>}
      {run.score_low != null && run.score_high != null && <small>
        {t("Interval", "分数区间", "区間")} {number(run.score_low, lang, 2)}–{number(run.score_high, lang, 2)}
      </small>}
      {flags.length > 0 && <small>{flags.join(" · ")}</small>}
    </>;
  }

  function planName(p: Point) {
    return displayPlan(lang === "zh" ? p.plan : p.plan_en || p.plan, lang);
  }
  function cost(p: Point, lower = false) {
    const tags = referenceTags([{ key: p.id, point: p, mapping: null, score: null }], lang);
    return <>
      <strong className={lower ? "better" : ""}>{p.unmetered ? unmeteredNote(p, lang) || t("Unmetered", "不计额度", "従量制限なし") : price(p.real_usd_per_mtok)}</strong>
      {p.monthly_yi != null && !p.unmetered && <small>{allowance(p, lang)} tokens{t("/mo", "/月", "/月")}</small>}
      {tags.length > 0 && <small>{tags.join(" · ")}</small>}
      <small><a href={modelPagePath(p.model, lang) + "#ev-" + pageSlug(p.id)}>
        {dataDateLine(p, lang) || t("Evidence", "查看依据", "出典")}
      </a></small>
    </>;
  }

  const apiRows = [
    ["input", t("Input", "输入", "入力")],
    ["cachedInput", t("Cache read", "缓存读取", "キャッシュ読込")],
    ["cacheWrite", t("Cache write", "缓存写入", "キャッシュ書込")],
    ["output", t("Output", "输出", "出力")],
  ] as const;
  return <div className="pair-results">
    <p className="pair-meta" role="status">
      <span>{t("Shared plans", "共同套餐", "共通プラン")} <b>{plans.length}</b></span>
      <span>{t("Matching workloads", "同口径套餐", "同一負荷")} <b>{comparablePlans.length}</b></span>
      <span>{t("Shared current boards", "当前共同榜单", "現在の共通評価")} <b>{boards.length}</b></span>
    </p>
    {comparablePlans.length > 0 && <p className="pair-summary">
      {t("Lower token cost on matching plans", "同口径套餐中单价更低的次数", "同条件で単価が安いプラン数")} · {a.name} {result.plansWon.a} / {comparablePlans.length}
      {" · "}{b.name} {result.plansWon.b} / {comparablePlans.length}
    </p>}
    {sides.some((m, i) => !m.benchmarks.length && !m.points.length && !api[i]) &&
      table(t("Model info", "模型资料", "モデル情報"), <>
        <tr><th scope="row">{t("Maker", "厂商", "開発元")}</th>{sides.map(m => <td key={m.id}>{m.maker}</td>)}</tr>
        <tr><th scope="row">{t("ID · source", "模型 ID · 来源", "ID・出典")}</th>{sides.map(m =>
          <td key={m.id}><a href={safeUrl(m.source)}>{m.id}</a></td>)}</tr>
        <tr><th scope="row">{t("Release", "发布日期", "公開日")}</th>{sides.map(m => <td key={m.id}>{m.releaseDate ?? "—"}</td>)}</tr>
      </>)}
    <h2 id="list">{t("API prices", "API 标价", "API 料金")}</h2>
    {api.some(Boolean) ? table(t("Per 1M tokens", "每百万 token", "100万トークンあたり"), <>
      {apiRows.map(([key, label]) => <tr key={key}><th scope="row">{label}</th>
        {api.map((ref, i) => <td key={i}>{ref ? formatApiAmount(ref.variant.rates[key], ref.variant.currency) : "—"}</td>)}</tr>)}
      <tr><th scope="row">{t("Billing scope", "计费条件", "適用条件")}</th>
        {api.map((ref, i) => <td key={i}>{ref ? <small><a href={ref.source ? safeUrl(ref.source) : undefined}>
          {apiPriceScope(ref.variant, lang)}</a></small> : "—"}</td>)}</tr>
    </>) : <p>{t("No API prices recorded for these models.", "两款模型均未收录 API 标价。", "両モデルの API 料金は未収録です。")}</p>}

    <h2 id="bench">{t("Leaderboards", "榜单成绩", "評価スコア")}</h2>
    <p>{boards.length ? t("Highest score per current board. Configurations can differ.", "每个当前榜单取最高分，评测配置可能不同。", "各現行評価の最高スコアです。設定は異なる場合があります。")
      : t("No shared leaderboard in the current data.", "当前收录的榜单中没有两者共同的成绩。", "現在のデータに共通の評価はありません。")}</p>
    {boardIds.length > 0 && table(t("Leaderboard", "榜单", "評価"), boardIds.map(id => {
      const win = boards.find(r => r.board === id)?.win;
      return <tr key={id}><th scope="row"><a href={safeUrl(data.boards[id].url)}>{data.boards[id].name}</a></th>
        {sides.map((m, i) => {
          const run = m.benchmarks.find(x => x.board === id)?.best;
          return <td key={m.id}>{run ? score(run, win?.side === (i ? "b" : "a")) : "—"}</td>;
        })}
      </tr>;
    }))}

    {snapshots.length > 0 && <details className="pair-archive">
      <summary>{t("Historical scores", "历史榜单成绩", "過去の評価")} · {snapshots.length}</summary>
      {table(t("Snapshot", "历史快照", "履歴"), snapshots.map(({ board, runs }) =>
        <tr key={board}><th scope="row">{data.boards[board].name.replace(/ — snapshot .*/, "")}
          <small>{data.boards[board].snapshot}</small></th>
          {runs.map(run => <td key={run.model}>{score(run, false)}</td>)}
        </tr>))}
    </details>}

    <h2 id="plans">{t("Subscription costs", "订阅成本", "サブスクリプション料金")}</h2>
    <p>{plans.length ? t("Lowest recorded rate per plan, in USD per 1M tokens. Ratios require matching workloads.",
      "每个套餐取最低记录单价，单位为美元/百万 token。仅在负载口径一致时计算倍数。",
      "各プランの最低記録単価（米ドル/100万トークン）。同じ負荷条件の場合のみ倍率を表示します。")
      : t("No shared plan with matching provider and monthly fee.", "暂无供应商和月费均一致的共同套餐。", "提供元と月額が一致する共通プランはありません。")}</p>
    {plans.length > 0 && table(t("Plan · monthly fee", "套餐 · 月费", "プラン・月額"), plans.map(row => {
      const names = [planName(row.a), planName(row.b)];
      return <tr key={sharedPlanKey(row.a)}><th scope="row">
        <a href={planPagePath(row.a.channel, row.a.plan_id, lang)}>{names[0].split(" · ")[0]}</a>
        <small>{formatApiAmount(row.a.price_usd, "USD")}</small>
        <small>{row.win.ratio == null ? t("Different or unmetered usage", "口径不同或不计额度", "条件差または上限なし") :
          row.win.ratio === 1 ? t("Same price", "同价", "同額") :
            t("Price ratio ", "价比 ", "価格比 ") + number(row.win.ratio, lang, 4) + "×"}</small>
      </th>
        {[row.a, row.b].map((p, i) => <td key={p.id}>
          {cost(p, row.win.side === (i ? "b" : "a"))}
          {names[i].includes(" · ") && <small>{names[i].split(" · ").slice(1).join(" · ")}</small>}
        </td>)}
      </tr>;
    }))}
    {others.some(ps => ps.length) && <details open={!plans.length}>
      <summary>{t("Other subscription options · USD per 1M tokens", "其他订阅选项 · 美元/百万 token", "その他のプラン・米ドル/100万トークン")}</summary>
      <div>{others.map((ps, i) => <div key={i}><b>{sides[i].name}</b>
        {!ps.length && <p>—</p>}
        {ps.map(p => <p key={p.id}><a href={planPagePath(p.channel, p.plan_id, lang)}>{planName(p)}</a><br/>{cost(p)}</p>)}
      </div>)}</div>
    </details>}
    <h2 id="basis">{t("How to read the comparison", "如何理解这些数据", "比較データの見方")}</h2>
    <p>{t("A dash means no recorded value. Green marks a higher score or a lower comparable cost.",
      "横线表示暂无数据。绿色表示该项分数较高或同口径成本较低。", "横線は未収録です。緑色はより高いスコアまたは同条件での安い単価です。")}</p>
    {workloads.size > 0 && <>
      <p>{t("Monthly allowances assume full use of the plan. Actual costs depend on usage, caching and output volume.",
        "月额度按充分使用套餐估算，实际成本取决于使用率、缓存命中率和输出量。",
        "月間枠は使い切った場合の値です。実際の費用は利用率、キャッシュ率、出力量に左右されます。")}</p>
      {[...workloads].map(([key, p]) => <p key={key}>{workloadLine(p, data.conventions, lang)}</p>)}
    </>}
    <p><a href={methodologyPath(lang)}>{t("Methodology and sources", "计算方法与来源", "計算方法と出典")}</a>
      {sides.every(m => m.points.length) && <> · <a href={explorerPath(lang, selection)}>
        {t("View both on the price–capability chart", "在价格与能力图中查看两者", "価格と性能のグラフで確認")}
      </a></>}
    </p>
  </div>;
}
