import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {addApiPricePoints} from './api-price-points.mjs';
import {mergeCurrentLeaderboards} from './current-leaderboards.mjs';
import {loadApiPrices} from './api-prices.mjs';
import {fileURLToPath} from 'node:url';
const read=p=>JSON.parse(readFileSync(new URL('../../'+p,import.meta.url),'utf8'));
const {catalog}=await loadApiPrices(fileURLToPath(new URL('../../data/api-prices',import.meta.url)));
const original=read('upstream/derived/points.json');
const base={...original,models:read('data/models.json').models,conventions:read('upstream/data/conventions.json'),configurations:[],mappings:[]};
const manifest=read('data/api-price-points.json');
test('reviewed API points preserve historical prices, calculate costs and join exact eligible configurations',()=>{
 const result=addApiPricePoints(base,catalog,manifest);
 assert.deepEqual(result.points.slice(0,base.points.length),base.points);
 const pro=result.points.find(p=>p.model==='kimi-k3.1-pro'&&p.price_origin==='maintained-api');
 assert.ok(Math.abs(pro.real_usd_per_mtok-.294)<1e-12);
 assert.equal(pro.monthly_tokens,null);
 assert.equal(pro.data_date,'2026-11-04');
 const joined=mergeCurrentLeaderboards(result,read('data/leaderboards/current.json'));
 const matches=joined.mappings.filter(m=>m.point_id===pro.id);
 const configIds=new Set(matches.map(m=>m.configuration_id));
 assert.equal(configIds.size,matches.length);
 const kimiConfigs=joined.configurations.filter(c=>configIds.has(c.configuration_id));
 assert.deepEqual([...new Set(kimiConfigs.map(c=>c.board))].sort(),[
  'aa_coding_agent_index_v2_1','aa_intelligence_index_v5_1_1','aa_terminal_bench_v4_1','arena_agent_mode_current',
  'arena_code_current','open_design_arena_current','terminal_bench_v4_1','vals_vibe_code_v1_1_1',
 ].sort(),'current AA Agent 2.1 without fallback, TB 4.1 and Arena rows join without borrowing other versions');
 const agents=kimiConfigs.filter(c=>c.board==='aa_coding_agent_index_v2_1');
 assert.equal(agents.length,2);
 assert.ok(agents.some(c=>c.reasoning_effort==='high'));
 assert.ok(matches.every(m=>m.quota_effort_matched===null));
 const fast=result.points.find(p=>p.model==='kimi-k3.1-pro-highspeed');
 assert.ok(!joined.mappings.some(m=>m.point_id===fast.id),'highspeed cannot borrow standard-model scores');
 for(const id of ['muse-wonder','minimax-m3.1-flash','deepseek-v4.1-flash-1017','beam-1.0','muse-spark-open','gpt-6.1-terra']){
  const point=result.points.find(p=>p.model===id&&p.price_origin==='maintained-api');
  assert.ok(point,id);assert.ok(joined.mappings.some(m=>m.point_id===point.id),id);
 }
 const terra=result.points.filter(p=>p.model==='gpt-6.1-terra');
 assert.ok(Math.abs(terra[0].real_usd_per_mtok-.10475)<1e-12);
 assert.ok(Math.abs(terra[1].real_usd_per_mtok-.197)<1e-12);
 assert.equal(terra[0].workload,'cacheWrite');
 assert.equal(result.points.find(p=>p.model==='beam-1.0').channel,'Baseten');
 assert.ok(!result.points.some(p=>p.model==='mistral-large-4'),'unresolved preview version does not get a current endpoint price');
});
test('Helium and Mistral 5 use standard rates and join only reviewed 5.1 model configurations',()=>{
 const joined=mergeCurrentLeaderboards(addApiPricePoints(base,catalog,manifest),read('data/leaderboards/current.json'));
 for(const [model,cost,efforts] of [
  ['gemini-helium',.14775,['high','low','medium','minimal','xhigh']],
  ['mistral-5-flash',.0325,['max']],['mistral-5-nano',.01625,['max']]
 ]){
  const points=joined.points.filter(p=>p.model===model&&p.price_origin==='maintained-api');
  assert.equal(points.length,1);
  assert.ok(Math.abs(points[0].real_usd_per_mtok-cost)<1e-12);
  const ids=new Set(joined.mappings.filter(m=>m.point_id===points[0].id).map(m=>m.configuration_id));
  const aa=joined.configurations.filter(c=>ids.has(c.configuration_id)&&c.board==='aa_intelligence_index_v5_1_1');
  assert.ok(aa.every(c=>c.model===model));
  assert.deepEqual(aa.map(c=>c.reasoning_effort).sort(),efforts);
 }
});
test('context bands and cache-write rates must remain explicitly reviewed',()=>{
 const entry=manifest.entries.find(e=>e.model==='gpt-6.1-terra');
 assert.throws(()=>addApiPricePoints(base,catalog,{version:1,entries:[{...entry,context:undefined}]}));
 const changed=structuredClone(catalog);
 delete changed.models['gpt-6.1-terra'].variants[0].rates.cacheWrite;
 assert.throws(()=>addApiPricePoints(base,changed,{version:1,entries:[entry]}));
});
test('price references alone do not create points; incomplete or changed billing fails closed',()=>{
 assert.deepEqual(addApiPricePoints(base,catalog,{version:1,entries:[]}).points,base.points);
 assert.throws(()=>addApiPricePoints(base,catalog,{version:1,entries:[manifest.entries[0],manifest.entries[0]]}));
 for(const changes of [{currency:'CNY'},{rates:{input:2,cachedInput:null,output:10,cacheWrite:2}},
   {rates:{input:2,cachedInput:.2,output:10,cacheWrite:4}},{context:{min:0,max:200000}}]){
   const changed=structuredClone(catalog);
   Object.assign(changed.models['kimi-k3.1-pro'].variants[0],changes);
   assert.throws(()=>addApiPricePoints(base,changed,manifest));
 }
});

test('Carbon uses dated Developer API prices with exactly one point at each promotion boundary',()=>{
 const pointsAt=day=>addApiPricePoints(base,catalog,manifest,day).points.filter(p=>p.model==='gemini-4-carbon'&&p.price_origin==='maintained-api');
 assert.equal(pointsAt('2026-11-12').length,0,'do not backdate the reviewed price');
 for(const day of ['2026-11-13','2026-11-30','2026-12-01','2027-01-01']){
  const points=pointsAt(day); assert.equal(points.length,1,day);
  const point=points[0],intro=day<='2026-11-30';
  assert.ok(Math.abs(point.real_usd_per_mtok-(intro?.197:.394))<1e-12,day);
  assert.equal(point.promo_until,intro?'2026-11-30':null);
  assert.equal(point.list_price.input,intro?2:4);
  assert.equal(point.list_price.cached,intro?.1:.2);
  assert.equal(point.list_price.output,intro?10:20);
  assert.equal(point.monthly_tokens,null);
  assert.equal(point.workload,'standard');
  assert.match(point.note_en,/implicit caching/);
  assert.match(point.note_en,/not a guaranteed hit rate/);
  assert.match(point.note_en,/not Google Cloud credits-back/);
 }
 const generated=addApiPricePoints(base,catalog,manifest,'2026-11-13');
 assert.deepEqual(generated.points.slice(0,base.points.length),base.points);
 const point=pointsAt('2026-11-13')[0];
 const joined=mergeCurrentLeaderboards(generated,read('data/leaderboards/current.json'));
 assert.ok(joined.mappings.some(m=>m.point_id===point.id),'exact Carbon identity joins its own scores');
 assert.throws(()=>addApiPricePoints(base,catalog,manifest,'2026-02-30'),/asOf/);
});

test('reviewed same-scope schedules carry both Carbon dates and reject overlapping prices',async()=>{
 const {buildApiPointSchedules}=await import('./api-price-points.mjs');
 const schedules=buildApiPointSchedules(base,catalog,manifest);
 const carbon=schedules.find(s=>s.alternatives[0].point.model==='gemini-4-carbon');
 assert.equal(carbon.alternatives.length,2);
 assert.equal(carbon.alternatives[1].point.real_usd_per_mtok,.394);
 const invalid=structuredClone(catalog);
 invalid.models['gemini-4-carbon'].variants[1].validFrom='2026-11-30';
 assert.throws(()=>buildApiPointSchedules(base,invalid,manifest),/Overlapping/);
});

test('Hydrogen uses upstream standard API point without duplication; Qwen4 Max and Inkling 2 Mini emit maintained API points',()=>{
 const all=addApiPricePoints(base,catalog,manifest,'2026-11-22');
 assert.equal(all.points.filter(p=>p.model==='gemini-4-hydrogen'&&p.price_origin==='maintained-api').length,0);
 const p=all.points.find(p=>p.id==='google_ai_hydrogen_api::gemini-4-hydrogen');
 assert.ok(p);
 assert.ok(Math.abs(p.real_usd_per_mtok-.14775)<1e-12);
 assert.deepEqual(p.list_price,{cached:.075,input:1.5,output:7.5,currency:'USD'});
 assert.equal(p.vendor,'Google');assert.equal(p.monthly_yi,null);assert.equal(p.billing,'metered');
 assert.equal(catalog.models['gemini-4-hydrogen'].variants.length,5);
 const joined=mergeCurrentLeaderboards(all,read('data/leaderboards/current.json'));
 const ids=new Set(joined.mappings.filter(m=>m.point_id===p.id).map(m=>m.configuration_id));
 const configs=joined.configurations.filter(c=>ids.has(c.configuration_id));
 assert.ok(configs.length>=10);
 assert.ok(configs.every(c=>c.model==='gemini-4-hydrogen'));
 assert.ok(configs.some(c=>c.board==='aa_intelligence_index_v5_1_1'&&c.reasoning_effort==='xhigh'));
 assert.ok(configs.some(c=>c.board==='arena_code_current')&&configs.some(c=>c.board==='arena_agent_mode_current'));
 const qwen=all.points.find(pt=>pt.id==='official-api:qwen4-max:singapore-implicit::qwen4-max');
 assert.ok(qwen && qwen.price_origin==='maintained-api');
 assert.ok(Math.abs(qwen.real_usd_per_mtok-.13275)<1e-12);
 assert.deepEqual(qwen.list_price,{cached:.075,input:1.5,output:4.5,currency:'USD'});
 const qwenCfgs=joined.configurations.filter(c=>joined.mappings.some(m=>m.point_id===qwen.id&&m.configuration_id===c.configuration_id));
 assert.ok(qwenCfgs.length>=4 && qwenCfgs.every(c=>c.model==='qwen4-max'));
 const inkling=all.points.find(pt=>pt.id==='official-api:inkling-2-mini:tinker-sampling::inkling-2-mini');
 assert.ok(inkling && inkling.price_origin==='maintained-api');
 assert.equal(inkling.channel,'Thinking Machines');
 assert.ok(Math.abs(inkling.real_usd_per_mtok-.0208)<1e-12);
 const inkCfgs=joined.configurations.filter(c=>joined.mappings.some(m=>m.point_id===inkling.id&&m.configuration_id===c.configuration_id));
 assert.ok(inkCfgs.length>=2 && inkCfgs.every(c=>c.model==='inkling-2-mini'));
});

test('SubQ switches at Pacific midnight and never prices Snap as a generation endpoint',async()=>{
 const {apiPriceDay}=await import('../../web/src/priceValidity.mjs');
 const before=new Date('2026-12-28T07:59:59Z'),after=new Date('2026-12-28T08:00:00Z');
 assert.equal(apiPriceDay('gemini-4-carbon',before),'2026-12-28');
 for(const [instant,day,price] of [[before,'2026-12-27',.05],[after,'2026-12-28',.10]]){
  assert.equal(apiPriceDay('subq-savant-1.5',instant),day);
  const {points}=addApiPricePoints(base,catalog,manifest,day);
  for(const model of ['subq-savant-1.4','subq-savant-1.5']){
   const rows=points.filter(p=>p.model===model&&p.price_origin==='maintained-api');
   assert.equal(rows.length,1);
   assert.deepEqual(rows[0].list_price,{cached:price/10,input:price,output:price*5,currency:'USD'});
  }
  assert.ok(!points.some(p=>p.model==='subq-snap-1.3'));
 }
});

test('Claude 5.6 prices use five-minute writes and exclude observed multi-model fallback',()=>{
 const all=addApiPricePoints(base,catalog,manifest);
 const joined=mergeCurrentLeaderboards(all,read('data/leaderboards/current.json'));
 for(const [model,expected] of [['claude-opus-5.6',.419],['claude-sonnet-5.6',.2095]]){
  const price=all.points.find(p=>p.model===model&&p.price_origin==='maintained-api');
  assert.ok(Math.abs(price.real_usd_per_mtok-expected)<1e-12);
  assert.equal(price.workload,'anthropic');
  const ids=new Set(joined.mappings.filter(m=>m.point_id===price.id).map(m=>m.configuration_id));
  const rows=joined.configurations.filter(c=>c.model===model);
  assert.ok(rows.some(c=>c.fallback_enabled&&ids.has(c.configuration_id)));
  assert.ok(rows.some(c=>c.fallback_observed));
  assert.ok(rows.filter(c=>c.fallback_observed).every(c=>!ids.has(c.configuration_id)));
 }
});
