import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mergeCodingPlans} from './coding-plans.mjs';
import {mergeCurrentLeaderboards} from './current-leaderboards.mjs';
const read = p => JSON.parse(readFileSync(new URL(`../../${p}`,import.meta.url)));
const upstream = read('upstream/derived/points.json');
const base = {...upstream, points:upstream.points.map(p=>({...p,plan_id:p.id.split('::')[0]})),
  models:read('data/models.json').models,conventions:read('upstream/data/conventions.json'),configurations:[],mappings:[]};
const manifest = read('data/coding-plans/current.json');
const result = mergeCodingPlans(base,manifest,{asOf:'2026-11-04'});
test('Current Go limits use monthly credits once, with distinct time bands and per-seat Teams fees',()=>{
  const peak=result.points.find(p=>p.id==='opencode_go::deepseek-v4.1-flash');
  const off=result.points.find(p=>p.id==='opencode_go::deepseek-v4.1-flash::off-peak');
  assert.ok(Math.abs(peak.real_usd_per_mtok-.001932)<1e-12);
  assert.equal(off.monthly_tokens,peak.monthly_tokens*2);
  assert.ok(Math.abs(off.real_usd_per_mtok-.000966)<1e-12);
  const plus=result.points.find(p=>p.id==='opencode_go_plus::deepseek-v4.1-flash');
  assert.equal(plus.monthly_tokens,peak.monthly_tokens*2);
  assert.equal(plus.price_usd,40);
  const teams=result.points.find(p=>p.id==='opencode_go_teams::deepseek-v4.1-flash');
  assert.equal(teams.price_usd,20);
  assert.ok(Math.abs(teams.monthly_tokens/peak.monthly_tokens-1.05)<1e-12);
});
test('Legacy fixed shared-pool mode still caps credits, and other plan fees are never copied',()=>{
  const changed=structuredClone(manifest);
  const plan=changed.plans.find(p=>p.id==='command_code_goat');plan.pool='shared';plan.sharedCreditsUsd=100;delete plan.poolFractions;
  changed.entries.find(e=>e.model==='kimi-k3.1-pro'&&e.plan==='command_code_goat').monthlyCreditsUsd=1000;
  const p=mergeCodingPlans(base,changed).points.find(p=>p.id==='command_code_goat::kimi-k3.1-pro');
  assert.ok(Math.abs(p.monthly_tokens-100/.294*1e6)<1e-6);
  assert.ok(Math.abs(result.points.find(p=>p.id==='opencode_go::kimi-k3.1-pro').real_usd_per_mtok-.049)<1e-12);
});
test('New Ollama credits are separate from legacy samples; original source values survive in the audit archive',()=>{
  const originals=new Map([...result.points.filter(p=>!p.price_origin),...result.supersededPoints].map(p=>[p.id,p]));
  for(const p of base.points) assert.deepEqual(originals.get(p.id),p);
  assert.ok(result.points.find(p=>p.id==='ollama_pro::deepseek-v4.1-flash').plan.includes('Legacy'));
  const p=result.points.find(p=>p.id==='ollama_pro_credits::deepseek-v4.1-flash-1017');
  assert.ok(Math.abs(p.real_usd_per_mtok-.00644)<1e-12);
  assert.ok(Math.abs(p.monthly_tokens-60/.01932*1e6)<1e-6);
});
test('New third-party points join current benchmarks by exact identity; officially upgraded aliases join only 1214',()=>{
  const d=mergeCurrentLeaderboards(result,read('data/leaderboards/current.json'));
  for(const id of ['opencode_go::kimi-k3.1-pro','opencode_go_plus::minimax-m3.1-flash','command_code_max_10::gpt-6.3-astra','command_code_goat::muse-spark-open','ollama_pro_credits::deepseek-v4.1-flash-1017']) assert.ok(d.mappings.some(m=>m.point_id===id),id);
  // Replay the historical AA inputs in the current board set. The archived
  // publication as a whole predates both Vals boards.
  const prior=read('data/leaderboards/history/e3efab9095c4cafd.json');
  const replay=read('data/leaderboards/current.json');
  replay.sources=replay.sources.map(s=>s.board.startsWith('aa_')?prior.sources.find(p=>p.id===s.id)??s:s);
  const archived=mergeCurrentLeaderboards(result,replay);
  assert.ok(archived.mappings.some(m=>m.point_id==='command_code_goat::ling-3.1-flash-1019'));
  const lingIds=new Set(d.configurations.filter(c=>c.model==='ling-3.1-flash-1019').map(c=>c.configuration_id));
  assert.ok(d.mappings.filter(m=>m.point_id==='command_code_goat::ling-3.1-flash-1019').every(m=>lingIds.has(m.configuration_id)));
  const upgraded=result.points.filter(p=>p.price_origin==='maintained-plan'&&['OpenCode','Command Code'].includes(p.channel)&&p.id.includes('::deepseek-v4.1-flash')&&!p.id.endsWith('-ultrafast'));
  assert.equal(upgraded.length,32);
  const ultrafast=result.points.filter(p=>p.price_origin==='maintained-plan'&&p.id.endsWith('::deepseek-v4.1-flash-ultrafast'));
  assert.equal(ultrafast.length,4);
  assert.ok(ultrafast.every(p=>p.model==='deepseek-v4.1-flash-ultrafast'));
  assert.ok(!result.points.some(p=>p.id==='command_code_go::deepseek-v4.1-flash-ultrafast'));
  for(const p of upgraded){
    assert.equal(p.model,'deepseek-v4.1-flash-1214');
    assert.ok(p.evidence.some(e=>e.url.startsWith('https://x.com/')||e.url.startsWith('https://commandcode.ai/docs/resources/pricing-limits')),p.id);
    const configIds=new Set(d.mappings.filter(m=>m.point_id===p.id).map(m=>m.configuration_id));
    assert.ok(configIds.size>0);
    assert.ok(d.configurations.filter(c=>configIds.has(c.configuration_id)).every(c=>c.model==='deepseek-v4.1-flash-1214'));
    const expected=d.configurations.filter(c=>c.model==='deepseek-v4.1-flash-1214'&&!c.price_mapping_exclusion);
    assert.equal(configIds.size,expected.length);
  }
  assert.ok(!result.points.some(p=>p.price_origin==='maintained-plan'&&p.model==='mistral-large-4'));
});

test('Announced premium releases use eligible tiers, actual caps and separately reviewed context rates',()=>{
  const get=id=>result.points.find(p=>p.id===id);
  assert.ok(!get('command_code_goat::gpt-6.1-terra'));
  assert.ok(!get('command_code_pro::gpt-6.1-sol'));
  assert.ok(!get('command_code_pro::muse-wonder'));
  const terra=get('command_code_pro::gpt-6.1-terra');
  assert.ok(Math.abs(terra.list_blended_usd_per_mtok-.10475)<1e-12);
  assert.ok(Math.abs(terra.monthly_tokens-20/.10475*1e6)<1e-6);
  const max=get('command_code_max_10::gpt-6.1-terra');
  assert.ok(Math.abs(max.monthly_tokens/terra.monthly_tokens-5)<1e-12); // $100 premium cap, not $150
  const long=get('command_code_pro::gpt-6.1-terra::long-context');
  assert.ok(Math.abs(long.list_blended_usd_per_mtok-.197)<1e-12);
  assert.ok(get('command_code_max_20::muse-wonder'));
  assert.ok(get('command_code_go::ornith-1.5-122b'));
  assert.ok(result.points.filter(p=>p.channel==='Cursor').every(p=>p.plan_gen==='legacy'));
  assert.ok(!result.points.some(p=>p.price_origin==='maintained-plan'&&p.model==='crouton-alpha'));
});

test('Argon is standard, Contributor history stays archived, and expiring discounts restore reviewed regular rates',()=>{
  const id='opencode_go::gemini-4-argon-contributor';
  const before=mergeCodingPlans(base,manifest,{asOf:'2026-11-30'}).points.find(p=>p.id===id);
  const after=mergeCodingPlans(base,manifest,{asOf:'2026-12-01'}).points.find(p=>p.id===id);
  assert.equal(before.model,'gemini-4-argon');
  assert.equal(after.real_usd_per_mtok,before.real_usd_per_mtok*2);
  assert.equal(after.monthly_tokens,before.monthly_tokens/2);
  assert.equal(after.promo_until,null);
  assert.ok(!after.plan.includes('50%'));
  assert.equal(result.supersededPoints.find(p=>p.id===id).model,'gemini-4-argon-contributor');
  const m=structuredClone(manifest);delete m.entries.find(e=>e.promoUntil).postPromoRates;
  assert.throws(()=>mergeCodingPlans(base,m),/fallback/);
});
test('Missing rates, identity evidence, unreviewed collisions and newer upstream data fail closed',()=>{
  for(const mutate of [m=>m.entries[0].rates.cache=null,m=>m.entries[0].identitySource='',m=>m.entries[0].rates.cacheWrite=999,m=>m.entries[0].monthlyCreditsUsd=0,m=>m.entries.push(m.entries[0])]){
    const m=structuredClone(manifest);mutate(m);assert.throws(()=>mergeCodingPlans(base,m));
  }
  const newer=structuredClone(base);newer.points.find(p=>p.id==='opencode_go::deepseek-v4.1-flash').data_date='2026-12-17';
  assert.throws(()=>mergeCodingPlans(newer,manifest),/Newer upstream/);
  const collision=structuredClone(manifest);collision.entries.find(e=>e.replaces?.includes('opencode_go::deepseek-v4.1-flash')).replaces=[];
  assert.throws(()=>mergeCodingPlans(base,collision),/overwrite/);
});

test('Checkpoint upgrades remove stale mappings while preserving unrelated and original evidence',()=>{
  const history=read('upstream/derived/benchmark-configurations.json');
  const originalMappings=read('upstream/derived/benchmark-points.json');
  const source={...base,configurations:history,mappings:originalMappings};
  const merged=mergeCodingPlans(source,manifest);
  const changed=new Set(['opencode_go::deepseek-v4.1-flash','opencode_go::hy4-flash','command_code_goat::deepseek-v4.1-flash','command_code_goat::deepseek-v4.1-flash-fast']);
  for(const entry of manifest.retiredUpstream)changed.add(entry.id);
  assert.ok(originalMappings.some(m=>changed.has(m.point_id)));
  assert.ok(!merged.mappings.some(m=>changed.has(m.point_id)));
  assert.deepEqual(merged.mappings,originalMappings.filter(m=>!changed.has(m.point_id)));
  assert.equal(source.mappings,originalMappings);
  assert.ok(source.points.find(p=>p.id==='opencode_go::deepseek-v4.1-flash').model==='deepseek-v4.1-flash');
  assert.ok(source.points.find(p=>p.id==='command_code_goat::deepseek-v4.1-flash-fast').model==='deepseek-v4.1-flash-fast');
  assert.ok(merged.points.find(p=>p.id==='command_code_goat::deepseek-v4.1-flash-fast').model==='deepseek-v4.1-flash-1214');
});

test('New upstream OpenCode Kimi and MiniMax rows are explicitly reviewed and archived without weakening guards',()=>{
  for(const model of ['kimi-k3.1-pro','minimax-m3.1-flash']) {
    const id=`opencode_go::${model}`;
    const entry=manifest.entries.find(e=>e.plan==='opencode_go'&&e.model===model);
    const original=base.points.find(p=>p.id===id);
    assert.ok(original,`Expected synced upstream sample: ${id}`);
    assert.ok(entry.replaces.includes(id));
    assert.equal(result.points.filter(p=>p.id===id).length,1);
    assert.equal(result.points.find(p=>p.id===id).price_origin,'maintained-plan');
    assert.deepEqual(result.supersededPoints.find(p=>p.id===id),original);
    const unreviewed=structuredClone(manifest);
    unreviewed.entries.find(e=>e.plan==='opencode_go'&&e.model===model).replaces=[];
    assert.throws(()=>mergeCodingPlans(base,unreviewed),/overwrite/);
    const newer=structuredClone(base);
    newer.points.find(p=>p.id===id).data_date=new Date(Date.parse(entry.checkedAt)+86400e3).toISOString().slice(0,10);
    assert.throws(()=>mergeCodingPlans(newer,manifest),/Newer upstream/);
  }
});

test('GOAT GLM-5.3 boost uses proportional windows, not a flat shared dollar pool',()=>{
 const p=result.points.find(p=>p.id==='command_code_goat::glm-5.3');
 assert.ok(Math.abs(p.monthly_tokens-60/.3092*1e6)<1e-6);
 assert.ok(Math.abs(p.real_usd_per_mtok-(10*.3092/60))<1e-12);
 assert.deepEqual(p.quota_pool_fractions,{monthly:1,fiveHour:.2,weekly:.5});
 assert.deepEqual(p.single_model_window_usd,{fiveHour:12,weekly:30});
 const full=result.points.find(p=>p.plan_id==='command_code_goat'&&p.single_model_window_usd?.fiveHour===20);
 assert.ok(full);assert.equal(full.single_model_window_usd.weekly,50);
 assert.equal(30/60+50/100,1);
 assert.match(p.note_en,/not additive/);assert.match(p.note,/不可相加/);
 assert.doesNotMatch(p.note_en,/\$100 shared monthly pool/);
 assert.doesNotMatch(p.note,/共享月池上限/);
 assert.equal(p.data_date,'2026-12-16');
 assert.deepEqual(result.supersededPoints.find(p=>p.id==='command_code_goat::glm-5.3'),base.points.find(p=>p.id==='command_code_goat::glm-5.3'));
});
test('proportional metadata fails closed without affecting other plans',()=>{
 for(const mutate of [p=>p.sharedCreditsUsd=100,p=>p.poolFractions.weekly=.6,p=>delete p.poolFractions,p=>p.poolFractions.extra=1,p=>p.poolFractions.fiveHour=NaN,p=>p.pool='shared']){
  const m=structuredClone(manifest);mutate(m.plans.find(p=>p.id==='command_code_goat'));
  assert.throws(()=>mergeCodingPlans(base,m),/pool|metadata/i);
 }
 const m=structuredClone(manifest);m.entries.find(e=>e.model==='glm-5.3'&&e.plan==='command_code_goat').monthlyCreditsUsd=20;
 const previous=mergeCodingPlans(base,m,{asOf:'2026-11-04'});
 assert.deepEqual(previous.points.filter(p=>p.plan_id!=='command_code_goat'),result.points.filter(p=>p.plan_id!=='command_code_goat'));
});

test('proportional window amounts avoid binary floating point noise',()=>{
 const m=structuredClone(manifest);
 m.entries.find(e=>e.plan==='command_code_goat'&&e.model==='glm-5.3').monthlyCreditsUsd=33;
 const p=mergeCodingPlans(base,m).points.find(p=>p.id==='command_code_goat::glm-5.3');
 assert.ok(p);assert.deepEqual(p.single_model_window_usd,{fiveHour:6.6,weekly:16.5});
 assert.match(p.note_en,/\$6\.6 per 5 hours and \$16\.5 per 7 days/);
 assert.doesNotMatch(p.note_en,/6\.600000/);assert.doesNotMatch(p.note,/6\.600000/);
});

test('Command Code Beam retirement preserves other providers, model identity and historical promotion evidence',()=>{
 const review=manifest.reviews.find(r=>r.channel==='Command Code'&&r.models.includes('beam-1.0'));
 assert.equal(review.status,'retired');assert.equal(review.checkedAt,'2026-11-14');
 assert.match(review.note.en,/v1\.89\.0/);
 assert.ok(base.models.some(m=>m.id==='beam-1.0'));
 assert.ok(manifest.reviews.some(r=>r.channel==='OpenCode'&&r.models.includes('beam-1.0')&&r.status==='temporary-free'));
 assert.ok(manifest.evidenceFiles.includes('evidence-2026-11-12.json'));
 assert.ok(manifest.evidenceFiles.includes('evidence-2026-11-13.json'),'preserve the intervening GOAT review');
 assert.ok(manifest.evidenceFiles.includes('evidence-2026-11-14.json'));
});

test('GOAT base Ling uses its reviewed $100 allowance without inheriting the 1019 identity',()=>{
 const id='command_code_goat::ling-3.1-flash';
 const p=result.points.find(p=>p.id===id);
 assert.equal(p.model,'ling-3.1-flash');
 assert.equal(p.data_date,'2026-11-15');
 assert.ok(Math.abs(p.monthly_tokens-100/.0702*1e6)<1e-6);
 assert.ok(Math.abs(p.real_usd_per_mtok-.00702)<1e-12);
 assert.deepEqual(p.single_model_window_usd,{fiveHour:20,weekly:50});
 assert.deepEqual(result.supersededPoints.find(p=>p.id===id),base.points.find(p=>p.id===id));
 const d=mergeCurrentLeaderboards(result,read('data/leaderboards/current.json'));
 const configIds=new Set(d.mappings.filter(m=>m.point_id===id).map(m=>m.configuration_id));
 assert.ok(d.configurations.filter(c=>configIds.has(c.configuration_id)).every(c=>c.model==='ling-3.1-flash'));
 assert.equal(result.points.find(p=>p.id===`${id}-1019`).model,'ling-3.1-flash-1019');
});

test('Pro non-Flash GLM-5.3 uses $70 and all Pro models share proportional windows',()=>{
 const p=result.points.find(p=>p.id==='command_code_pro::glm-5.3');
 assert.ok(Math.abs(p.monthly_tokens-70/.3092*1e6)<1e-6);
 assert.ok(Math.abs(p.real_usd_per_mtok-(20*.3092/70))<1e-12);
 assert.deepEqual(p.single_model_window_usd,{fiveHour:14,weekly:35});
 assert.equal(p.data_date,'2026-12-16');
 for(const p of result.points.filter(p=>p.plan_id==='command_code_pro')) {
  assert.equal(p.quota_pool,'proportional');
  assert.deepEqual(p.quota_pool_fractions,{monthly:1,fiveHour:.2,weekly:.5});
  assert.doesNotMatch(p.note_en,/shared monthly pool|Shared limits:/);
  assert.doesNotMatch(p.note,/共享月池上限|共享上限/);
 }
 const flash=result.points.find(p=>p.id==='command_code_pro::glm-5.3-flash');
 assert.deepEqual(flash.single_model_window_usd,{fiveHour:22,weekly:55});
 assert.equal(35/70+55/110,1);
 for(const mutate of [p=>p.sharedCreditsUsd=110,p=>p.poolFractions.weekly=.6,p=>delete p.poolFractions]) {
  const m=structuredClone(manifest);mutate(m.plans.find(p=>p.id==='command_code_pro'));
  assert.throws(()=>mergeCodingPlans(base,m),/pool/i);
 }
 const m=structuredClone(manifest);m.plans.find(p=>p.id==='command_code_pro').id='unreviewed_plan';
 assert.throws(()=>mergeCodingPlans(base,m),/pool/i);
});

test('GLM-5.3 Flash capacity boosts preserve prices and have visible conditional terms, not invented expiry dates',()=>{
 for(const [plan,credits,fee] of [['command_code_go',10,1],['command_code_goat',100,10],['command_code_pro',110,20]]) {
  const p=result.points.find(p=>p.id===`${plan}::glm-5.3-flash`);
  assert.equal(p.promo_condition,'capacity-limited');
  assert.equal(p.promo_until,null);
  assert.ok(Math.abs(p.monthly_tokens-credits/.03535*1e6)<1e-6);
  assert.ok(Math.abs(p.real_usd_per_mtok-fee*.03535/credits)<1e-12);
  assert.match(p.note,/容量允许期间.*未公布固定截止日期/);
  assert.match(p.note_en,/while capacity lasts.*No fixed end date/);
  assert.ok(p.evidence.some(e=>e.label==='Conditional promotion terms'&&e.url.startsWith('https://commandcode.ai/')));
 }
 assert.equal(result.points.filter(p=>p.promo_condition).length,3);
 for(const mutate of [e=>e.promoCondition='permanent',e=>delete e.promoSource,e=>e.promoSource='http://example.com',e=>e.promoUntil='2026-12-01',e=>delete e.promoCondition]) {
  const m=structuredClone(manifest);mutate(m.entries.find(e=>e.id==='command_code_pro::glm-5.3-flash'));
  assert.throws(()=>mergeCodingPlans(base,m),/promotion/i);
 }
});

test('December 2026 coding plan updates cover glm-5.4, minimax-m4, ergo-1.0, subq-savant-1.4 and step-5 GA',()=>{
 const current=mergeCodingPlans(base,manifest,{asOf:'2026-12-04'});
 for(const id of [
  'opencode_go::glm-5.4','opencode_go::minimax-m4','opencode_go::step-5','opencode_go::hy4-flash',
  'command_code_goat::glm-5.4','command_code_goat::minimax-m4','command_code_goat::ergo-1.0',
  'command_code_goat::subq-savant-1.4','command_code_goat::inkling-2-small','command_code_goat::step-5',
  'ollama_pro_credits::glm-5.4','ollama_pro_credits::ergo-1.0','ollama_pro_credits::inkling-2-small',
 ]) {
  assert.ok(current.points.some(p=>p.id===id),`missing coding plan point: ${id}`);
 }
 assert.ok(!current.points.some(p=>p.id==='command_code_go::glm-5.4'),'GLM-5.4 requires GOAT or higher on Command Code');
 assert.ok(!current.points.some(p=>p.id==='command_code_go::step-5-preview'),'Step 5 GA requires GOAT or higher on Command Code');
 const ergo=current.points.find(p=>p.id==='command_code_goat::ergo-1.0');
 assert.ok(ergo);
 assert.equal(ergo.workload,'standard');
 assert.equal(ergo.list_price.input,1.25);
 assert.match(ergo.note_en,/Cache-write scenario: all 2\.5% fresh input is billed at \$1\.25\/MTok/);
});

test('Reviewed plan rates preserve annual billing, shared windows and cache-write bands',()=>{
  const active=mergeCodingPlans(base,manifest,{asOf:'2026-12-17'});
  const find=id=>active.points.find(p=>p.id===id);
  const annual=active.points.filter(p=>p.plan_id==='ollama_pro_credits_annual');
  assert.ok(annual.length>0);
  for(const p of annual){
    const monthly=find(p.id.replace('ollama_pro_credits_annual::','ollama_pro_credits::'));
    assert.equal(p.price_usd,16.67);
    assert.equal(p.monthly_tokens,monthly.monthly_tokens);
    assert.match(p.note_en,/\$200 upfront/);
    assert.equal(p.list_blended_usd_per_mtok,monthly.list_blended_usd_per_mtok);
  }
  const fable=find('command_code_max_10::claude-fable-5.2');
  assert.ok(Math.abs(fable.monthly_tokens-100/(.97*.2+.025*10+.005*40)*1e6)<1e-5);
  assert.equal(find('command_code_max_20::claude-fable-5.2').monthly_tokens,2*fable.monthly_tokens);
  const luna=find('opencode_go::gpt-6-luna');
  assert.equal(luna.list_price.input,.125);
  assert.equal(find(luna.id+'::long-context').list_price.input,.25);
  assert.ok(luna.monthly_tokens>find(luna.id+'::long-context').monthly_tokens);
  for(const id of ['command_code_goat::muse-spark-1.3-contributor','command_code_goat::mimo-v2.5-pro']){
    assert.ok(!find(id));
    assert.deepEqual(active.supersededPoints.find(p=>p.id===id),base.points.find(p=>p.id===id));
  }
  assert.ok(!active.points.some(p=>['crux-alpha','flint-1.1','iceman-contributor-free','swe-2.1'].includes(p.model)));
});
