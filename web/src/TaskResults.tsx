import { useState } from "react";
import type { Configuration, Lang } from "./types";
import { effortLabel, intlLocale, tr } from "./domain";
import { modelPagePath } from "./pageLinks";

type Axis = "cost" | "minutes" | "tokens";
type Metric = Axis | "score" | "almost" | "strict";

export default function TaskResults({ configs, lang }: { configs: Configuration[]; lang: Lang }) {
  const [axis,setAxis] = useState<Axis>("cost");
  const [sort,setSort] = useState<{key:Metric;desc:boolean}>({key:"score",desc:true});
  const [highlight,setHighlight] = useState("");
  const t = (en:string,zh:string,ja:string) => tr(lang,en,zh,ja);
  const rows = configs.flatMap(c => {
    const m = c.task_metrics;
    if (!m) return [];
    return [{c, score:c.score, almost:m.almost, strict:m.strict, cost:c.mean_cost_usd_per_task,
      minutes:m.seconds/60, tokens:m.tokens == null ? null : m.tokens/1e6}];
  });
  if (!rows.length) return null;
  const program = rows[0].strict!=null;
  const axes:Axis[] = ["cost","minutes","tokens"];
  const columns:Metric[] = program ? ["score","almost","strict",...axes] : ["score",...axes];
  const labels = {
    score:program?t("Raw pass","平均通过率","平均通過率"):t("Score","功能得分","スコア"),
    almost:t("≥95% passed","通过 ≥95%","95%以上合格"),
    strict:t("Fully solved","完全解决","完全解決"),
    cost:t("Cost (USD)","成本 (USD)","費用 (USD)"),
    minutes:t("Time (min)","耗时 (分钟)","時間 (分)"),
    tokens:t("Tokens (M)","Token (百万)","トークン (百万)")
  };
  const fmt=(key:Metric,value:number|null|undefined) => value==null ? "—" :
    value.toLocaleString(intlLocale(lang),{maximumFractionDigits:value>0&&value<0.01?5:2})+(axes.includes(key as Axis)?"":"%");
  const points=rows.filter(r=>(r[axis]??0)>0);
  const values=points.map(r=>r[axis]!);
  const min=Math.min(...values),max=Math.max(...values);
  const x=(n:number)=>max===min ? 50 : 100*Math.log(n/min)/Math.log(max/min);
  const focus=points.find(r=>r.c.configuration_id===highlight)??points[0];
  const ordered=[...rows].sort((a,b)=>{
    const av=a[sort.key],bv=b[sort.key];
    if(av==null||bv==null) return Number(av==null)-Number(bv==null);
    return (av-bv)*(sort.desc?-1:1);
  });
  return <details className="task-results">
    <summary>{t("Score vs. task cost, time and tokens","按任务比较得分、成本、耗时与 token","タスク別のスコア・費用・時間・トークン比較")} · {rows.length}</summary>
    <p>{t("Vals AI averages per task across all listed runs. Token counts use tasks with usage data. Dashes mark missing values, which the plot omits.",
      "这里展示 Vals AI 各配置的单任务平均值，独立于套餐筛选。Token 按有记录的任务取平均。缺失值显示为横线，不参与对应绘图。",
      "Vals AI の全設定のタスク当たり平均値です。トークンは記録のあるタスクのみで集計。欠損値は横線で示し、該当するグラフから除外します。")}</p>
    <div className="task-axes">
      {axes.map(key=><button type="button" key={key} aria-pressed={axis===key} onClick={()=>setAxis(key)}>{labels[key]}</button>)}
    </div>
    {focus && <>
      <div className="task-readout"><strong>{focus.c.variant}</strong> · {labels.score} {fmt("score",focus.score)} · {labels[axis]} {fmt(axis,focus[axis])}</div>
      <div className="task-plot">
        {[100,75,50,25,0].map(n=><div key={n} style={{top:(100-n)+"%"}}><span>{n}%</span></div>)}
        {points.map(r=>{
          const id=r.c.configuration_id;
          const label=r.c.variant+" · "+fmt("score",r.score)+" · "+labels[axis]+" "+fmt(axis,r[axis]);
          return <button key={id} type="button" aria-label={label} title={label}
            className={r===focus?"focus":""} style={{left:x(r[axis]!)+"%",top:(100-r.score)+"%"}}
            onMouseEnter={()=>setHighlight(id)} onFocus={()=>setHighlight(id)} onClick={()=>setHighlight(id)}/>;
        })}
      </div>
      <div className="task-scale"><span>{fmt(axis,min)}</span><span>{labels[axis]} · {t("log scale","对数轴","対数軸")}</span><span>{fmt(axis,max)}</span></div>
    </>}
    <div className="task-scroll">
      <table>
        <thead><tr><th>{t("Model","模型","モデル")}</th>
          {columns.map(key=><th key={key} scope="col" aria-sort={sort.key===key?(sort.desc?"descending":"ascending"):"none"}>
            <button type="button" onClick={()=>setSort({key,desc:sort.key===key?!sort.desc:!axes.includes(key as Axis)})}>
              {labels[key]} {sort.key===key?(sort.desc?"↓":"↑"):"↕"}</button>
          </th>)}</tr></thead>
        <tbody>{ordered.map(r=><tr key={r.c.configuration_id} onMouseEnter={()=>setHighlight(r.c.configuration_id)}>
          <td><a href={modelPagePath(r.c.model,lang)}>{r.c.variant}</a>{r.c.reasoning_effort && <small> · {effortLabel(r.c.reasoning_effort,lang)}</small>}</td>
          {columns.map(key=><td key={key}>{fmt(key,r[key])}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </details>;
}
