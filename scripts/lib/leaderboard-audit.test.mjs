import test from 'node:test';
import assert from 'node:assert/strict';
import { flightText, parseAuditSource, fetchAuditSource, compareAudit, resolveModel } from './leaderboard-audit.mjs';
const flight = value => `<script>self.__next_f.push(${JSON.stringify([1,value])})</script>`;
const aa = {initialModels:[{slug:'example-high',name:'Example (High)',deprecated:false,intelligenceIndex:42,scores:{'terminalbench-4-0':0.5}}],
  modelsAndReleases:{models:[{slug:'example-high',releaseSlug:'example'}],releases:[{slug:'example',name:'Example',releaseDate:'2026-10-20',creator:{name:'Maker'}}]},
  title:'Artificial Analysis Intelligence Index v5.0.1'};
const html = flight('1:'+JSON.stringify(aa));
test('reads JSON split between flight chunks without executing source scripts', () => {
  assert.equal(flightText(flight('1:{"ok":')+flight('true}')), '1:{"ok":true}');
  assert.throws(()=>flightText('<script>throw new Error("not JSON")</script>'));
});
test('AA audit uses release identity rather than reasoning configuration as a new model', () => {
  const parsed=parseAuditSource('aa-models',html);
  assert.equal(parsed.version,'5.0.1');
  assert.equal(parsed.rows[0].identity,'Example');
  assert.equal(parsed.rows[0].score,42);
  assert.equal(parseAuditSource('aa-terminal',html).rows[0].score,50);
  const upgraded=structuredClone(aa);upgraded.initialModels[0].scores['terminalbench-5-0']=0.4;
  const next=parseAuditSource('aa-terminal',flight('1:'+JSON.stringify(upgraded)));
  assert.equal(next.version,'5.0');assert.equal(next.rows[0].score,40);
  const noScore=structuredClone(aa);noScore.initialModels[0].intelligenceIndex=null;
  assert.throws(()=>parseAuditSource('aa-models',flight('1:'+JSON.stringify(noScore))));
});
test('empty or changed source shapes cannot be treated as unchanged', () => {
  for(const adapter of ['aa-models','aa-agents','terminal','design','arena']) assert.throws(()=>parseAuditSource(adapter,'<h1>Unavailable</h1>'));
  assert.throws(()=>parseAuditSource('deepswe','{"rows":[]}'));
});
test('strict identity matching keeps dated releases and preview variants separate', () => {
  const models=[{id:'deepseek-v4.1-flash',name:'DeepSeek V4.1 Flash'},{id:'minimax-m3.1-flash-preview',name:'MiniMax M3.1 Flash Preview'}];
  assert.equal(resolveModel('deepseek-v4-1-flash',models),'deepseek-v4.1-flash');
  assert.equal(resolveModel('DeepSeek V4.1 Flash 1017',models),null);
  assert.equal(resolveModel('MiniMax M3.1 Flash',models),null);
});
test('methodology changes suppress score comparisons; routers remain distinct', () => {
  const source={board:'aa',url:'https://example.com',baselineVersion:'4.3'};
  const parsed={version:'5.0.1',rows:[{identity:'Example',label:'Example',sourceId:'ex',score:30},{identity:'Example',label:'Router',router:true,sourceId:'router',score:50}]};
  const r=compareAudit(source,parsed,[{id:'example',name:'Example'}],[{board:'aa',model:'example',score:99,raw_record:{secondary:{slug:'ex'}}}]);
  assert.equal(r.versionChanged,true);
  assert.deepEqual(r.scoreDifferences,[]);
  assert.equal(r.rows[1].status,'router-review');
});
test('same-version scores and task costs are compared independently using exact source IDs', () => {
  const result=compareAudit({board:'deep',baselineVersion:'1.1'},{version:'1.1',rows:[{identity:'Example',label:'Example',sourceId:'ex',score:70,meanCost:4.4}]},[{id:'example',name:'Example'}],
    [{board:'deep',model:'example',score:70,mean_cost_usd_per_task:6.5,raw_record:{secondary:{config:'ex'}}}]);
  assert.equal(result.newConfigurations.length,0);
  assert.equal(result.scoreDifferences.length,0);
  assert.equal(result.costDifferences.length,1);
});
test('OpenDesign reads raw quality scores rather than weighted recommendation scores', () => {
  const parsed=parseAuditSource('design','<script type="application/json" id="model-rankings-weighted">[{"name":"Example","score":20}]</script><script type="application/json" id="model-rankings-data">[{"name":"Example","maker":"Maker","score":91}]</script>');
  assert.equal(parsed.version,null);
  assert.equal(parsed.rows[0].score,91);
});

test('AA enabled fallback is evidence distinct from observed fallback usage',()=>{
 const payload=structuredClone(aa);payload.initialModels[0].name='Example (High, Default Fallback)';
 const row=parseAuditSource('aa-models',flight('1:'+JSON.stringify(payload))).rows[0];
 assert.equal(row.fallbackEnabled,true);assert.equal(row.fallback,undefined);
 assert.match(row.label,/Default Fallback/);
});
test('AA agents accepts new shortName and legacy name without parsing harness labels as models',()=>{
 const variants=[{id:'new',model:{release:{shortName:'Example'},effort:{slug:'high'}},displayLabel:'Harness - Example (High, Default Fallback)',safety:{fallbackAttemptCount:0}},
 {id:'old',model:{release:{name:'Legacy'}},displayLabel:'Harness - Legacy',safety:{fallbackAttemptCount:2}},
 {id:'unknown',model:{release:{name:'Unknown usage'}},displayLabel:'Harness - Unknown usage (Default Fallback)'}];
 const body='<h1>Coding Agent Index v2.0</h1>'+flight('1:'+JSON.stringify(variants.map(r=>({...r,indexScore:.42,agentName:'Harness'}))));
 const rows=parseAuditSource('aa-agents',body).rows;
 assert.equal(rows[0].identity,'Example');assert.equal(rows[0].fallbackEnabled,true);assert.equal(rows[0].fallback,false);
 assert.equal(rows[1].identity,'Legacy');assert.equal(rows[1].fallback,true);
 assert.equal(rows[2].fallback,null);
});

test('TB 4.1 preserves official row metadata and states unknown regrade provenance',()=>{
 const row={id:'uuid',created_at:'2026-11-13T01:22:52Z',updated_at:'2026-11-13T02:00:00Z',rank:1,
 metadata:{date:'2026-11-09',model_display:{label:'Fable 5.2',url:'https://example.com/model'},agent_display:{label:'Claude Code'},reasoning_effort:'max'},
 metrics:{accuracy:65.76,accuracy_ci95_half_width:2.85,n_trials:330,successes:217}};
 const body=flight('1:'+JSON.stringify({state:{queries:[{state:{data:{leaderboard:{title:'Terminal-Bench 4.1',updated_at:'2026-11-13'},rows:[row]}}}]}}));
 const parsed=parseAuditSource('terminal',body);const r=parsed.rows[0];
 assert.equal(parsed.version,'4.1');assert.equal(r.sourceId,'uuid');assert.equal(r.modelReleaseDate,'2026-11-09');
 assert.equal(r.sourceCreatedAt,row.created_at);assert.equal(r.sourceUpdatedAt,row.updated_at);assert.equal(r.nTrials,330);assert.equal(r.nSuccesses,217);
 assert.equal(r.scoreProvenance,'not-disclosed-per-row');assert.match(r.recordNote.en,/not evidence of a fresh/);assert.match(r.recordNote.zh,/逐行来源未披露/);
 assert.deepEqual(parsed.recordNote,r.recordNote);assert.match(parsed.coverage,/retained 4.0/);assert.equal(r.regraded,undefined);assert.equal(r.runDate,undefined);
 const legacy=parseAuditSource('terminal',body.replace('Terminal-Bench 4.1','Terminal-Bench 4.0'));
 assert.equal(legacy.rows[0].scoreProvenance,undefined);
});

test('explicit source identity maps never infer same-label runs or unknown catalog IDs',()=>{
 const models=[{id:'reviewed',name:'Same name'},{id:'other',name:'Other'}];
 const source={board:'arena',url:'https://arena.ai',baselineVersion:null,identityBySourceId:{a:'reviewed',b:'other',invalid:'absent',router:'reviewed'}};
 const rows=['a','b','missing','invalid','router'].map(sourceId=>({sourceId,identity:'Same name',label:'Same name (High)',score:42,...(sourceId==='router'?{router:true}:{})}));
 const excludedSourceRows=[{sourceId:'autoeval',reason:'not-human-votes'}];
 const result=compareAudit(source,{version:null,rows,excludedSourceRows},models,[]);
 assert.deepEqual(result.rows.map(r=>r.model),['reviewed','other',null,null,null]);
 assert.equal(result.rows.at(-1).status,'router-review');
 assert.deepEqual(result.excludedSourceRows,excludedSourceRows);
 assert.equal(result.observedConfigurations,5);
 const empty=compareAudit({...source,identityBySourceId:{}},{version:null,rows:[rows[0]]},models,[]);
 assert.equal(empty.rows[0].model,null);
 const {identityBySourceId,...legacy}=source;
 assert.equal(compareAudit(legacy,{version:null,rows:[rows[0]]},models,[]).rows[0].model,'reviewed');
});

const modernAA = () => ({
 initialModels:[{release:{slug:'gemini-4-hydrogen'},name:'Gemini 4 Hydrogen (Xhigh)',deprecated:false,intelligenceIndex:53.9192287317542,scores:{'terminalbench-4-0':0.535353535353535}}],
 releases:[{slug:'gemini-4-hydrogen',name:'Gemini 4 Hydrogen',releaseDate:'2026-11-12',creator:{name:'Google'},modelNames:['Gemini 4 Hydrogen (Xhigh)']}],
 evaluations:{intelligenceIndex:{name:'Artificial Analysis Intelligence Index v5.0.1'}},
 staleNavigationTitle:'Artificial Analysis Intelligence Index v4.3'
});
const parseModernAA = (value,adapter='aa-models') => parseAuditSource(adapter,flight('1:'+JSON.stringify(value)));
test('split AA release directory verifies the creator and release name before joining',async()=>{
 const {releases,...page}=modernAA();
 const model=page.initialModels[0];
 model.release.name=releases[0].name;
 model.modelCreatorName='Google';
 const get=async url=>flight('1:'+JSON.stringify(url==='https://artificialanalysis.ai/models/releases'?{releases}:page));
 const fetchBoard=()=>fetchAuditSource({adapter:'aa-models',url:'https://example.org/models'},get);
 assert.equal((await fetchBoard()).rows[0].identity,releases[0].name);
 model.modelCreatorName='Different';
 await assert.rejects(fetchBoard,/identity mismatch/);
 model.modelCreatorName='Google';
 model.release.name+=' Preview';
 await assert.rejects(fetchBoard,/identity mismatch/);
});
test('Terminal-Bench resolves only the promised leaderboard for the requested package and version',()=>{
 const pkg='terminal-bench/terminal-bench';
 const query={queryKey:['leaderboard',pkg,'4-1-0'],promise:'$@28'};
 const data={leaderboard:{package:pkg,name:'4-1-0',title:'Terminal-Bench 4.1'},rows:[{id:'example',metrics:{accuracy:56.97},
   metadata:{model_display:{label:'Copilot Fusion'},agent_display:{label:'GitHub Copilot'},reasoning_effort:'max'}}]};
 const parse=()=>parseAuditSource('terminal',flight('1:'+JSON.stringify({state:{queries:[query]}})+'\n28:'+JSON.stringify(data)));
 assert.equal(parse().rows[0].router,true);
 data.leaderboard.name='4-0-0';
 assert.throws(parse,/query mismatch/);
 query.promise='$@29';
 assert.throws(parse,/Missing Flight record/);
});
test('modern AA payload uses exact release-name keys and real release URLs without inventing variant slugs',()=>{
 const parsed=parseModernAA(modernAA()),row=parsed.rows[0];
 assert.equal(parsed.version,'5.0.1');assert.equal(row.score,53.9192287317542);
 assert.equal(row.identity,'Gemini 4 Hydrogen');assert.equal(row.releaseSlug,'gemini-4-hydrogen');
 assert.equal(row.sourceId,'local:aa-configuration:["gemini-4-hydrogen","Gemini 4 Hydrogen (Xhigh)"]');
 assert.equal(row.sourceIdKind,'local-release-name-key');assert.equal(row.effort,'xhigh');
 assert.equal(row.source,'https://artificialanalysis.ai/models/releases/gemini-4-hydrogen');
 const terminal=parseModernAA(modernAA(),'aa-terminal');assert.equal(terminal.version,'4.0');assert.equal(terminal.rows[0].score,53.5353535353535);
 const legacy=parseAuditSource('aa-models',html).rows[0];assert.equal(legacy.sourceId,'example-high');assert.equal(legacy.sourceIdKind,undefined);
});
test('modern AA accepts generalEvaluations Intelligence Index metadata and rejects deprecated or missing entries',()=>{
 const fromGeneral = () => {
  const payload = modernAA();
  payload.evaluations = {
   generalEvaluations: [
    { href: '/evaluations/artificial-analysis-intelligence-index', deprecated: false, name: 'Artificial Analysis Intelligence Index v5.0.1' },
   ],
   headlineIndexes: [],
  };
  return payload;
 };
 assert.equal(parseModernAA(fromGeneral()).version, '5.0.1');
 for (const mutate of [
  v => { v.evaluations.generalEvaluations[0].deprecated = true; },
  v => { v.evaluations.generalEvaluations[0].name = 'Artificial Analysis Intelligence Index'; },
  v => { v.evaluations.generalEvaluations = []; },
 ]) {
  const payload = fromGeneral();
  mutate(payload);
  assert.throws(() => parseModernAA(payload), /AA version missing/);
 }
});

test('modern AA rejects missing, conflicting or duplicate identities and missing evaluation metadata',()=>{
 for(const mutate of [
  v=>{delete v.initialModels[0].release;},v=>{v.initialModels[0].release.slug='unknown';},
  v=>{v.initialModels[0].name='';},v=>{v.initialModels[0].name='Unreviewed High';},
  v=>{v.releases.push(structuredClone(v.releases[0]));},
  v=>{v.initialModels.push(structuredClone(v.initialModels[0]));},
  v=>{v.releases[0].slug='../other';},v=>{delete v.evaluations;},
  v=>{v.evaluations.intelligenceIndex.name='Unknown index';},
  v=>{v.initialModels[0].intelligenceIndex='54';},v=>{v.initialModels=[];}
 ]) {const payload=modernAA();mutate(payload);assert.throws(()=>parseModernAA(payload));}
});
test('modern AA keeps distinct efforts and fallback configurations separate',()=>{
 const payload=modernAA();payload.releases[0].modelNames.push('Gemini 4 Hydrogen (High, Default Fallback)');
 payload.initialModels.push({...payload.initialModels[0],name:'Gemini 4 Hydrogen (High, Default Fallback)'});
 const rows=parseModernAA(payload).rows;assert.equal(rows.length,2);assert.notEqual(rows[0].sourceId,rows[1].sourceId);
 assert.equal(rows[1].effort,'high');assert.equal(rows[1].fallbackEnabled,true);
});

test('AA distinguishes persistent reasoning from a fixed effort',()=>{
 const p=modernAA(), name='GPT-6.3 Astra (Persistent)';
 p.releases[0]={slug:'gpt-6-3-astra',name:'GPT-6.3 Astra',creator:{name:'OpenAI'},modelNames:[name]};
 p.initialModels[0]={release:{slug:p.releases[0].slug},name,intelligenceIndex:62.96};
 assert.equal(parseModernAA(p).rows[0].effort,'persistent');
});

test('modern AA permits releases without optional variant lists while retaining exact row identity',()=>{
 for(const modelNames of [undefined,[]]) {const p=modernAA();p.releases[0].modelNames=modelNames;assert.equal(parseModernAA(p).rows.length,1);}
});

const agent21 = () => ({id:'agent-21',displayLabel:'Claude Code - Claude Haiku 5.5 (Max)',agentName:'Claude Code',isRouter:false,
 model:{release:{shortName:'Claude Haiku 5.5'},effort:{slug:'max'}},indexScore:.295910380688606,indexComponentCount:3,evalCount:3,
 evals:['frontiercode-v2.0','swe-atlas-qna','terminal-bench-v4'].map(datasetIndexName=>({datasetIndexName,weight:1/3})),
 safety:{fallbackAttemptCount:3,attemptCount:966},mean:{costUsd:null},versions:{'terminal-bench-v4':{min:{version:'2.1.291'}}}});
const parse21 = rows => parseAuditSource('aa-agents','<h1>Coding Agent Index v2.1</h1>'+flight('1:'+JSON.stringify(rows)));
test('AA effort references resolve before comparing duplicate agent rows',()=>{
 const row=agent21(),copy=structuredClone(row);
 copy.model.effort='$91:props:comparisons:0:rows:0:model:effort';
 const parse=()=>parseAuditSource('aa-agents','<h1>Coding Agent Index v2.1</h1>'+flight('91:'+
   JSON.stringify(['$','tag',null,{comparisons:[{rows:[row]}]}])+'\n92:'+JSON.stringify(copy)));
 assert.deepEqual(parse().rows.map(r=>r.effort),['max']);
 copy.model.effort='$91:props:comparisons:0:rows:1:model:effort';
 assert.throws(parse,/Missing AA agent effort/);
});
test('AA agent 2.1 validates components and preserves measured fallback, harness and cost caveats',()=>{
 const r=agent21(),p=parse21([r]),row=p.rows[0];assert.equal(p.version,'2.1');assert.equal(row.fallback,true);assert.equal(row.fallbackEnabled,false);
 assert.equal(row.fallbackAttemptCount,3);assert.equal(row.attemptCount,966);assert.equal(row.meanCost,null);assert.deepEqual(row.harnessVersions,r.versions);
 assert.match(row.recordNote.en,/Not comparable with 2.0/);assert.match(row.recordNote.en,/not subscription/);assert.deepEqual(row.recordNote,p.recordNote);
 assert.equal(parse21([r,r]).rows.length,1,'identical repeated serialized payload is not a second configuration');
 const router={...r,id:'router',isRouter:true,model:null};assert.equal(parse21([router]).rows[0].router,true);
});
test('AA agent compact and detailed duplicates agree on all shared fields',()=>{
 const compact=agent21(), detail={...compact,harnessSlug:'claude-code',hasReasoningNote:false,toolCalls:{calls:5}};
 for(const pair of [[compact,detail],[detail,compact]]) assert.equal(parse21(pair).rows.length,1);
 assert.throws(()=>parse21([compact,detail,{...detail,harnessSlug:'codex'}]),/Conflicting/);
 assert.throws(()=>parse21([detail,{...compact,model:null}]),/Conflicting/);
});
test('AA agent 2.1 rejects component changes, unknown shapes and conflicting repeated IDs',()=>{
 for(const mutate of [r=>r.evals.pop(),r=>r.evals[0].datasetIndexName='frontiercode-v1.1',r=>r.evals[0].weight=.5,
 r=>r.indexComponentCount=2,r=>r.evalCount=2,r=>r.indexScore=null,r=>r.indexScore=1.1,r=>delete r.model,r=>r.model=null,r=>delete r.isRouter,
 r=>delete r.agentName,r=>delete r.safety,r=>r.safety.fallbackAttemptCount=-1,r=>r.safety.fallbackAttemptCount=1000]) {const row=agent21();mutate(row);assert.throws(()=>parse21([row]));}
 const row=agent21();assert.throws(()=>parse21([row,{...row,indexScore:.8}]),/Conflicting/);
});

test('AA agent 2.1 quarantines rows with model: null and display.model without inferring base models',()=>{
 const unlinked={...agent21(),id:'agent-21-unlinked',agentName:'Devin CLI',displayLabel:'Devin CLI - GLM-5.3-Flash',display:{agent:'Devin CLI',model:'GLM-5.3-Flash'},model:null};
 const parsed=parse21([unlinked]);
 assert.equal(parsed.rows.length,1);
 assert.equal(parsed.rows[0].unlinkedModel,true);
 assert.equal(parsed.rows[0].router,false);
 const audited=compareAudit({board:'aa_coding_agent_index',url:'https://artificialanalysis.ai/agents/coding-agents',baselineVersion:'2.1'},parsed,[{id:'glm-5.3-flash',name:'GLM 5.3 Flash'}],[],{'Devin CLI - GLM-5.3-Flash':'glm-5.3-flash'});
 assert.equal(audited.rows[0].model,null);
 assert.equal(audited.rows[0].status,'identity-review');
});

test('AA Omniscience and FrontierCode 2.0 parse versions and scores from modern AA payload',()=>{
 const p=modernAA();
 p.initialModels[0].omniscience=-12.5;
 p.initialModels[0].scores['frontiercode-2-0']=.4912;
 p.evaluations={generalEvaluations:[
  {href:'/evaluations/omniscience',deprecated:false,name:'AA-Omniscience v1.1: Knowledge and Hallucination Benchmark'},
 ]};
 const omni=parseModernAA(p,'aa-omniscience');
 assert.equal(omni.version,'1.1');assert.equal(omni.rows[0].score,-12.5);
 const fc=parseModernAA(p,'aa-frontiercode');
 assert.equal(fc.version,'2.0');assert.ok(Math.abs(fc.rows[0].score-49.12)<1e-12);
});

test('FrontierCS 2 parses static JS data literals without executing scripts',async()=>{
 const dataJs='UPDATED="December 20, 2026",MODELS=[{id:"astra63",name:"GPT-6.3 Astra",short:"GPT-6.3 Astra",h:"Codex CLI",lab:"OpenAI"},{id:"step",name:"Step 5 Preview",short:"Step 5 Preview",h:"Step Code",lab:"StepFun"}],ECI={astra63:[68.1,59.2,79.2,48],step:[12.9,-.2,27.3,48]},COST={astra63:[19.1206,48],step:[.4186,48]};';
 const html='<script defer src="/assets/js/fcs2-data.js?v=123"></script>';
 const parsed=await fetchAuditSource({adapter:'frontier-cs',board:'frontier_cs_2',url:'https://frontier-cs.org/'},async url=>url.endsWith('.js?v=123')?dataJs:html);
 assert.equal(parsed.version,null);assert.equal(parsed.sourceUpdatedAt,'2026-12-20');
 assert.equal(parsed.rows.length,2);
 assert.equal(parsed.rows[0].sourceId,'astra63');assert.equal(parsed.rows[0].score,68.1);assert.equal(parsed.rows[0].meanCost,19.1206);
 assert.equal(parsed.rows[1].scoreLow,-0.2);assert.equal(parsed.rows[1].meanCost,0.4186);
 await assert.rejects(()=>fetchAuditSource({adapter:'frontier-cs',board:'frontier_cs_2',url:'https://frontier-cs.org/'},async()=>'<script src="https://evil.example/assets/js/fcs2-data.js"></script>'),/cross-origin/);
});
