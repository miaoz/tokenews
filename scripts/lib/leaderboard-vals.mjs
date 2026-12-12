import {parse} from 'parse5';

const specs = {
  vals_vibe_code: {slug:'vibe-code-v1-1-1',id:'vibe_code_bench_v1_1_1',title:'Vibe Code Bench v1.1.1',tasks:50,version:'1.1.1'},
  vals_programbench: {slug:'programbench',id:'programbench',title:'ProgramBench',tasks:200,version:'1'}
};
const attr=(node,key)=>node.attrs?.find(a=>a.name===key)?.value;
const text=node=>node.value ?? (node.childNodes??[]).map(text).join('');
const clean=node=>text(node).replace(/\s+/g,' ').trim();
function* nodes(node,tag) {
  if(node.tagName===tag) yield node;
  for(const child of node.childNodes??[]) yield* nodes(child,tag);
}
function check(value,reason) {
  if(!value) throw Error('Vals AI review required: '+reason);
}
const percent=x=>Number.isFinite(x)&&x>=0&&x<=100;
const nonnegative=x=>Number.isFinite(x)&&x>=0;
const notes={
  vals_programbench:{
    en:'Mean hidden-test pass rate across 200 programs with mini-SWE-agent. Vals AI ranks by fully solved programs by default. See both measures below.',
    zh:'使用 mini-SWE-agent，按 200 个程序的隐藏测试平均通过率比较。Vals AI 原榜默认按完全解决率排名，两项指标均列在下方。',
    ja:'mini-SWE-agent で200件のプログラムを評価し、非公開テストの平均通過率で比較します。Vals AI の標準順位は完全解決率に基づきます。両方の指標を下に掲載しています。'
  },
  vals_vibe_code:{
    en:'OpenHands builds web apps from scratch. Each workflow must pass every step. The score averages the test pass rates of the apps.',
    zh:'OpenHands 从零开发 Web 应用。每条流程须通过全部步骤，分数为各应用功能测试通过率的平均值。',
    ja:'OpenHands が Web アプリをゼロから構築。各操作の全手順が成功した場合に合格とし、アプリごとの機能テスト通過率を平均します。'
  }
};

// Read only the public benchmark table and the matching same-origin dataset
// advertised by that page. Never follow arbitrary URLs from the document.
export function valsPage(source,html) {
  const spec=specs[source.board],doc=parse(html);
  check(spec && source.url==='https://www.vals.ai/benchmarks/'+spec.slug,'unrecognized source');
  const titles=[...nodes(doc,'h1')].map(clean);
  check(titles.length===1&&titles[0]===spec.title,'title or version changed');
  const assets=[...nodes(doc,'link')].map(n=>attr(n,'href')).filter(href=>
    href?.startsWith('/_astro/benchmark_view_'+spec.id+'.') && /^\/_astro\/benchmark_view_[\w-]+\.[\w-]+\.json$/.test(href));
  check(assets.length===1,'missing or duplicate benchmark file');
  const tables=[...nodes(doc,'table')].filter(t=>attr(t,'aria-labelledby')==='benchmark-leaderboard-title');
  check(tables.length===1,'missing or duplicate leaderboard');
  const labels=new Map();
  for(const a of nodes(tables[0],'a')) {
    const id=attr(a,'href')?.match(/^\/models\/([\w.-]+)$/)?.[1]?.replace('_','/');
    check(id && !labels.has(id) && clean(a),'invalid or duplicate model link');
    labels.set(id,clean(a));
  }
  return {asset:new URL(assets[0],source.url).href,labels};
}

export function parseVals(board,{labels,asset},{metadata:m,tasks}) {
  const spec=specs[board], program=board==='vals_programbench';
  check(spec && m?.benchmark===spec.title && m.slug===spec.slug && m.benchmark_id===spec.id &&
    m.version===spec.version && m.archived===false && m.mode==='agentic' && m.token_tasks_measured===spec.tasks &&
    m.tasks?.overall==='Overall','methodology or task count changed');
  check(/^\d{4}-\d{2}-\d{2}$/.test(m.updated)&&new Date(m.updated).toISOString().slice(0,10)===m.updated,'invalid update date');
  if(program) check(m.tasks.partial==='Raw Pass Rate'&&m.tasks.almost==='Almost Resolved'&&m.tasks.strict==='Fully Resolved','metric changed');
  const ids=new Set(m.models);
  check(ids.size===m.total_models && ids.size===m.models.length && ids.size===labels.size && ids.size>0,'partial model list');
  for(const key of program?['overall','partial','almost','strict']:['overall']){
    const scores=tasks?.[key];
    check(scores && Object.keys(scores).length===ids.size && [...ids].every(id=>labels.has(id)&&percent(scores[id]?.accuracy)),key+' score coverage');
  }
  const rows=[...ids].map(sourceId=>{
    const r=tasks.overall[sourceId],label=labels.get(sourceId);
    check(program?r.harness===null:r.harness==='OpenHands','harness changed for '+sourceId);
    check((r.cost_per_test===null||nonnegative(r.cost_per_test)) && nonnegative(r.latency),'task cost or time for '+sourceId);
    const totals=r.token_totals??null,n=r.token_tasks_measured??null;
    check(totals===null?n===null:Number.isInteger(n)&&n>0&&n<=spec.tasks&&nonnegative(totals?.input_tokens)&&nonnegative(totals?.output_tokens),'token counts for '+sourceId);
    // Cached input and reasoning are already included in input and output.
    const tokens=totals?(totals.input_tokens+totals.output_tokens)/n:null;
    const score=program?tasks.partial[sourceId].accuracy:r.accuracy;
    const taskMetrics={seconds:r.latency,tokens,tokenTasks:n};
    if(program){
      taskMetrics.almost=tasks.almost[sourceId].accuracy;
      taskMetrics.strict=tasks.strict[sourceId].accuracy;
      check(taskMetrics.strict===r.accuracy && taskMetrics.almost>=taskMetrics.strict &&
        score>=taskMetrics.strict,'inconsistent ProgramBench scores for '+sourceId);
    }
    const effort=r.reasoning_effort??r.compute_effort;
    check(effort===null||typeof effort==='string','effort for '+sourceId);
    return {sourceId,identity:label,label,score,harness:program?'mini-SWE-agent':r.harness,effort,
      meanCost:r.cost_per_test,taskMetrics,sourceUpdatedAt:m.updated};
  });
  rows.sort((a,b)=>b.score-a.score||a.sourceId.localeCompare(b.sourceId,'en'));
  // ProgramBench's displayed headline rank belongs to the strict metric.
  // Compute the rank for the exact series we publish, with tied scores sharing a rank.
  for(const row of rows) row.metricRank=rows.findIndex(r=>r.score===row.score)+1;
  return {version:m.version,sourceUpdatedAt:m.updated,asset,rows,recordNote:notes[board],
    coverage:'Vals AI · '+spec.title+' · '+(program?'Raw Pass Rate':'Score')+' · '+rows.length+' configurations'};
}
