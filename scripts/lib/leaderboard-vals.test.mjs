import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseVals,valsPage} from './leaderboard-vals.mjs';
import {prepareCurrentSource} from './current-leaderboards.mjs';
import {publicationSources} from './leaderboard-manifest.mjs';
const read=file=>JSON.parse(readFileSync(new URL('../../data/leaderboards/'+file,import.meta.url),'utf8'));
const manifest=read('audit-sources.json');
const source=manifest.publicationOnly.find(s=>s.board==='vals_programbench');
const html='<h1>Program<wbr>Bench</h1><link href="/_astro/benchmark_view_programbench.hash.json"><table aria-labelledby="benchmark-leaderboard-title"><tr><th><a href="/models/a_b">B</a></th></tr></table>';
const page=valsPage(source,html);
function fixture(){
 const record={accuracy:0,latency:60,cost_per_test:null,harness:null,reasoning_effort:'high',
   token_totals:{input_tokens:100,cache_read_tokens:50,output_tokens:20,reasoning_tokens:10},token_tasks_measured:2};
 return {metadata:{benchmark:'ProgramBench',slug:'programbench',benchmark_id:'programbench',version:'1',
   token_tasks_measured:200,mode:'agentic',archived:false,total_models:1,models:['a/b'],updated:'2026-12-09',
   tasks:{overall:'Overall',partial:'Raw Pass Rate',strict:'Fully Resolved',almost:'Almost Resolved'}},
   tasks:{overall:{'a/b':record},partial:{'a/b':{accuracy:50}},almost:{'a/b':{accuracy:15}},strict:{'a/b':{accuracy:0}}}};
}
test('Vals ties public model labels to same-origin files and fails closed when markup changes',()=>{
 assert.equal(page.asset,'https://www.vals.ai/_astro/benchmark_view_programbench.hash.json');
 assert.equal(page.labels.get('a/b'),'B');
 for(const bad of [html+html,html.replace('/_astro','https://example.org/_astro'),html.replace('Bench','Bench 2')]){
   assert.throws(()=>valsPage(source,bad),/review required/);
 }
});
test('ProgramBench plots the raw rate while preserving strict zeros, null cost and token denominators',()=>{
 const parsed=parseVals(source.board,page,fixture());
 const row=parsed.rows[0];
 assert.equal(row.score,50);
 assert.equal(row.meanCost,null);
 assert.deepEqual(row.taskMetrics,{seconds:60,tokens:60,tokenTasks:2,almost:15,strict:0});
 const catalog={models:[{id:'b',name:'B'}]};
 const identities={vals:{'a/b':{label:'B',model:'b'}}};
 assert.equal(prepareCurrentSource(source,parsed,'2026-12-11',catalog,identities).rows[0].model,'b');
 row.label='B Preview';
 assert.equal(prepareCurrentSource(source,parsed,'2026-12-11',catalog,identities).rows[0].exclusion,'identity-review-required');
});
test('Vals rejects stale definitions, partial files, malformed scores and incompatible task counts',()=>{
 for(const mutate of [d=>d.metadata.version='2',d=>d.metadata.total_models++,d=>d.metadata.archived=true,
  d=>d.metadata.token_tasks_measured=100,d=>d.metadata.tasks.partial='Overall',d=>delete d.tasks.strict,
  d=>d.tasks.almost['a/b'].accuracy=101,d=>d.tasks.overall['a/b'].accuracy=1,
  d=>d.tasks.overall['a/b'].cost_per_test=-1,d=>d.tasks.overall['a/b'].token_tasks_measured=0]){
  const d=fixture();mutate(d);assert.throws(()=>parseVals(source.board,page,d),/review required/);
 }
});
test('nine daily sources, with DeepSWE retained in the upstream audit and historical snapshot',()=>{
 const boards=publicationSources(manifest).map(s=>s.board);
 assert.equal(boards.length,9);
 assert.ok(!boards.includes('deepswe_1_1'));
 assert.ok(manifest.sources.find(s=>s.board==='deepswe_1_1').auditOnly);
 assert.deepEqual(boards,read('current.json').sources.map(s=>s.board));
 assert.equal(read('history/652be04687f9217e.json').sources.find(s=>s.board==='deepswe_1_1').rows.length,70);
 assert.throws(()=>publicationSources({...manifest,publicationOnly:[source,source]}));
});
