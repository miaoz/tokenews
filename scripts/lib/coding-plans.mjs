// Reviewed subscription credits are independent of upstream quota samples.
// Preserve superseded samples for audit; never copy a quota to a new model.
export function mergeCodingPlans(data, manifest, {asOf = new Date().toISOString().slice(0,10)} = {}) {
  if (manifest.version !== 1 || !Array.isArray(manifest.entries)) throw Error('Invalid coding plan manifest');
  if (!manifest.evidenceFiles?.length || manifest.evidenceFiles.some(f=>!/^evidence-[0-9-]+\.json$/.test(f))) throw Error('Invalid plan evidence archive');
  const models = new Map(data.models.map(m => [m.id, m]));
  const plans = new Map(manifest.plans.map(p => [p.id, p]));
  if (plans.size !== manifest.plans.length) throw Error('Duplicate coding plan');
  const validDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
  const https = s => { try { return new URL(s).protocol === 'https:'; } catch { return false; } };
  const positive = n => typeof n === 'number' && Number.isFinite(n) && n > 0;
  if (!validDate(asOf)) throw Error('Invalid coding plan calculation date');
  const mix = data.conventions.standardTokenMix;
  if (mix.cache !== .97 || mix.input !== .025 || mix.output !== .005) throw Error('Coding plan workload needs review');
  for (const p of plans.values()) if (!p.note?.en || !p.note?.zh || (p.note?.ja !== undefined && !p.note.ja) || !p.name || !p.channel) throw Error('Incomplete plan metadata');
  for (const p of plans.values()) {
    if (p.pool === 'proportional') {
      const f=p.poolFractions;
      if (!['command_code_goat','command_code_pro'].includes(p.id) || p.sharedCreditsUsd != null || !f ||
          f.monthly !== 1 || f.fiveHour !== .2 || f.weekly !== .5 ||
          Object.keys(f).some(k=>!['monthly','fiveHour','weekly'].includes(k))) throw Error('Proportional pool needs review');
    } else if (p.poolFractions != null) throw Error('Unexpected proportional metadata');
    if (p.currency != null && !['USD', 'CNY'].includes(p.currency)) throw Error('Unsupported coding plan currency');
    if (p.currency === 'CNY' && (!positive(p.monthlyLocalPrice) || !positive(data.conventions?.usdPerCny))) throw Error('Invalid CNY coding plan price');
    if (p.confidence != null && !['medium', 'high'].includes(p.confidence)) throw Error('Invalid coding plan confidence');
  }
  for (const r of manifest.reviews ?? []) if (!validDate(r.checkedAt) || !https(r.source) || !r.note?.en || !r.note?.zh || (r.note?.ja !== undefined && !r.note.ja) || !r.models?.length || [...r.models, ...(r.relatedModels ?? [])].some(id=>!models.has(id))) throw Error('Invalid plan availability review');
  const replacements = new Set(), generated = [], ids = new Set();
  for (const record of manifest.entries) {
    if (record.promoCondition != null && (record.promoCondition !== 'capacity-limited' ||
        !https(record.promoSource) || record.promoUntil)) throw Error('Conditional promotion needs reviewed terms without an invented expiry');
    if (record.promoSource != null && !record.promoCondition) throw Error('Unexpected conditional promotion source');
    const plan = plans.get(record.plan);
    const isCreditsPool = plan?.pool === 'credits';
    const isTokenBudget = plan?.pool === 'token-budget';
    if (record.promoUntil && (!validDate(record.promoUntil) || (isCreditsPool ? !record.postPromoCreditRates : !record.postPromoRates) || !record.postPromoScope?.en || !record.postPromoScope?.zh || (record.postPromoScope?.ja !== undefined && !record.postPromoScope.ja))) throw Error('Promotion needs an expiry and reviewed fallback');
    const expired = record.promoUntil && asOf > record.promoUntil;
    const e = expired
      ? (isCreditsPool ? {...record, creditRates: record.postPromoCreditRates, scope: record.postPromoScope, promoUntil: null}
        : {...record, rates: record.postPromoRates, scope: record.postPromoScope, promoUntil: null})
      : record;
    const model = models.get(e.model);
    const isCny = plan?.currency === 'CNY';
    const feeUsdExact = isCny ? plan.monthlyLocalPrice / data.conventions.usdPerCny : plan?.monthlyUsd;
    const feeUsdDisplay = isCny ? Number(feeUsdExact.toFixed(2)) : plan?.monthlyUsd;
    if (!plan || !model || !positive(feeUsdExact) || !validDate(e.checkedAt) ||
        !https(e.source) || !https(e.identitySource) || !e.endpoint || !e.identityNote?.en || !e.identityNote?.zh || (e.identityNote?.ja !== undefined && !e.identityNote.ja))
      throw Error(`Invalid coding plan provenance: ${e.model}`);
    if (!['model', 'shared', 'proportional', 'credits', 'token-budget'].includes(plan.pool)) throw Error('Invalid credit pool');
    const scope = e.scope ?? { en: '', zh: '' };
    const id = e.id ?? `${plan.id}::${model.id}`;
    if (ids.has(id)) throw Error(`Duplicate coding plan point: ${id}`);
    ids.add(id);
    for (const oldId of e.replaces ?? []) {
      const old = data.points.find(p => p.id === oldId);
      if (!old || replacements.has(oldId)) throw Error(`Invalid superseded point: ${oldId}`);
      if (old.data_date > e.checkedAt) throw Error(`Newer upstream quota needs review: ${oldId}`);
      replacements.add(oldId);
    }
    let tokens, cost = null, listPrice = null, dRatio = null, windows = null, note;
    if (isCreditsPool) {
      if (data.conventions.monthWeeks !== 4) throw Error('Coding plan monthWeeks needs review');
      if ((plan.weeklyCredits != null) === (plan.monthlyCredits != null)) throw Error('Credit pool needs weeklyCredits or monthlyCredits');
      const baseCredits = plan.weeklyCredits != null ? plan.weeklyCredits * data.conventions.monthWeeks : plan.monthlyCredits;
      const basis = plan.creditRateBasisTokens ?? 1e6;
      const cr = e.creditRates;
      const mult = e.quotaMultiplier ?? 1;
      if (!positive(baseCredits) || !positive(basis) || !positive(mult) || !cr) throw Error('Invalid credit pool parameters');
      for (const key of ['cache', 'input', 'output']) if (!(typeof cr[key] === 'number' && Number.isFinite(cr[key]) && cr[key] >= 0)) throw Error('Incomplete credit rates');
      if (cr.cacheWrite != null && (!positive(cr.cacheWrite) || (cr.cacheWrite !== cr.input && e.freshInputBilling !== 'cache-write'))) throw Error('Cache write billing needs review');
      if (e.freshInputBilling != null && (e.freshInputBilling !== 'cache-write' || !positive(cr.cacheWrite))) throw Error('Invalid fresh input billing');
      const creditInput = e.freshInputBilling === 'cache-write' ? cr.cacheWrite : cr.input;
      const weightedCredits = mix.cache * cr.cache + mix.input * creditInput + mix.output * cr.output;
      if (!positive(weightedCredits)) throw Error('Free or unknown quota must not create a finite credit point');
      tokens = (baseCredits / weightedCredits) * basis * mult;
      const realPrice = feeUsdExact / tokens * 1e6;
      if (e.listRatesUsd) {
        const lr = e.listRatesUsd;
        for (const key of ['cache', 'input', 'output']) if (!(typeof lr[key] === 'number' && Number.isFinite(lr[key]) && lr[key] >= 0)) throw Error('Incomplete listRatesUsd');
        cost = mix.cache * lr.cache + mix.input * lr.input + mix.output * lr.output;
        if (!positive(cost)) throw Error('Invalid listRatesUsd');
        listPrice = { cached: lr.cache, input: lr.input, output: lr.output, currency: 'USD' };
        dRatio = realPrice / cost;
      }
      const unit = plan.creditUnit ?? { en: 'credits', zh: '积分', ja: 'クレジット' };
      const feeZh = isCny ? `¥${plan.monthlyLocalPrice}（折合 $${feeUsdDisplay}）` : `$${feeUsdDisplay}`;
      const feeEn = isCny ? `¥${plan.monthlyLocalPrice} ($${feeUsdDisplay})` : `$${feeUsdDisplay}`;
      const poolZh = plan.weeklyCredits != null ? `每周 ${plan.weeklyCredits.toLocaleString('en-US')} ${unit.zh} × 4 周 = ${baseCredits.toLocaleString('en-US')} ${unit.zh}/月` : `月 ${baseCredits.toLocaleString('en-US')} ${unit.zh}`;
      const poolEn = plan.weeklyCredits != null ? `${plan.weeklyCredits.toLocaleString('en-US')} ${unit.en}/week × 4 weeks = ${baseCredits.toLocaleString('en-US')} ${unit.en}/month` : `${baseCredits.toLocaleString('en-US')} ${unit.en}/month`;
      const poolJa = plan.weeklyCredits != null ? `週 ${plan.weeklyCredits.toLocaleString('en-US')} ${unit.ja} × 4 週 = 月 ${baseCredits.toLocaleString('en-US')} ${unit.ja}` : `月 ${baseCredits.toLocaleString('en-US')} ${unit.ja}`;
      const multZh = mult !== 1 ? `（×${mult} 倍额度系数）` : '';
      const multEn = mult !== 1 ? ` (×${mult} quota multiplier)` : '';
      const multJa = mult !== 1 ? `（×${mult} 枠倍率）` : '';
      note = {
        zh: `套餐月费 ${feeZh}；官方额度池 ${poolZh}${multZh}。按全部有效额度用于该模型计算：97% 缓存读、2.5% 非缓存输入、0.5% 输出，每 ${basis.toLocaleString('en-US')} token 消耗 ${weightedCredits.toFixed(4)} ${unit.zh}。同套餐各模型及各计费时段不可相加。${plan.note.zh} ${scope.zh} ${e.identityNote.zh}`,
        en: `Monthly fee ${feeEn}; official pool ${poolEn}${multEn}. Assumes the entire pool goes to this model under 97% cache reads, 2.5% fresh input, 0.5% output (${weightedCredits.toFixed(4)} ${unit.en} per ${basis.toLocaleString('en-US')} tokens). Models and time bands within one plan are alternatives, not additive. ${plan.note.en} ${scope.en} ${e.identityNote.en}`,
        ja: `月額料金 ${feeEn}、公式枠 ${poolJa}${multJa}。全枠を本モデルに使用した場合（キャッシュ読込 97%・通常入力 2.5%・出力 0.5%、${basis.toLocaleString('en-US')} トークンあたり ${weightedCredits.toFixed(4)} ${unit.ja}）。同一プラン内のモデル・時間帯は排他的で合算できません。${plan.note.ja ?? plan.note.en}${scope.ja ?? scope.en ? ` ${scope.ja ?? scope.en}` : ''} ${e.identityNote.ja ?? e.identityNote.en}`,
      };
    } else if (isTokenBudget) {
      if (data.conventions.monthWeeks !== 4) throw Error('Coding plan monthWeeks needs review');
      if ((plan.weeklyInputTokens != null) === (plan.monthlyTokens != null)) throw Error('Token-budget pool needs weeklyInputTokens or monthlyTokens');
      const budgetTokens = plan.weeklyInputTokens != null ? plan.weeklyInputTokens * data.conventions.monthWeeks : plan.monthlyTokens;
      const w = plan.tokenWeights;
      const mult = e.tokenMultiplier ?? 1;
      if (!positive(budgetTokens) || !positive(mult) || !w) throw Error('Invalid token-budget parameters');
      for (const key of ['cache', 'input', 'output']) if (!(typeof w[key] === 'number' && Number.isFinite(w[key]) && w[key] >= 0)) throw Error('Incomplete tokenWeights');
      const weightedShare = mix.cache * w.cache + mix.input * w.input + mix.output * w.output;
      if (!positive(weightedShare)) throw Error('Invalid token-budget weightedShare');
      tokens = (budgetTokens / mult) / weightedShare;
      const budgetM = (budgetTokens / 1e6).toFixed(0);
      note = {
        zh: `套餐月费 $${feeUsdDisplay}；月计费 token 预算 ${budgetM}M（消耗倍率 ${mult}×，权重：缓存读 ${w.cache}× / 新输入 ${w.input}× / 输出 ${w.output}×）。在标准负载（97% 缓存读、2.5% 非缓存输入、0.5% 输出）下，月总 token = 预算 ÷ ${mult} ÷ ${weightedShare.toFixed(4)}。同套餐各模型不可相加。${plan.note.zh} ${scope.zh} ${e.identityNote.zh}`,
        en: `Monthly fee $${feeUsdDisplay}; monthly billed token budget ${budgetM}M (${mult}× burn multiplier; weights: cache ${w.cache}× / fresh input ${w.input}× / output ${w.output}×). Under 97% cache reads, 2.5% fresh input, 0.5% output, monthly total tokens = budget / ${mult} / ${weightedShare.toFixed(4)}. Models within one plan are alternatives, not additive. ${plan.note.en} ${scope.en} ${e.identityNote.en}`,
        ja: `月額料金 $${feeUsdDisplay}、月間課金トークン予算 ${budgetM}M（消費倍率 ${mult}×、重み：キャッシュ ${w.cache}× / 新規入力 ${w.input}× / 出力 ${w.output}×）。標準負荷（97% / 2.5% / 0.5%）での月間総トークン数 = 予算 ÷ ${mult} ÷ ${weightedShare.toFixed(4)}。同一プラン内のモデルは合算できません。${plan.note.ja ?? plan.note.en}${scope.ja ?? scope.en ? ` ${scope.ja ?? scope.en}` : ''} ${e.identityNote.ja ?? e.identityNote.en}`,
      };
    } else {
      if (!positive(e.monthlyCreditsUsd)) throw Error('Invalid credit pool');
      if (plan.sharedCreditsUsd != null && !positive(plan.sharedCreditsUsd)) throw Error('Invalid shared cap');
      if (plan.pool === 'shared' && !positive(plan.sharedCreditsUsd)) throw Error('Missing shared cap');
      for (const key of ['cache', 'input', 'output']) if (!(typeof e.rates[key] === 'number' && Number.isFinite(e.rates[key]) && e.rates[key] >= 0)) throw Error('Incomplete token rates');
      if (e.rates.cacheWrite != null && (!positive(e.rates.cacheWrite) || (e.rates.cacheWrite !== e.rates.input && e.freshInputBilling !== 'cache-write'))) throw Error('Cache write billing needs review');
      if (e.freshInputBilling != null && (e.freshInputBilling !== 'cache-write' || !positive(e.rates.cacheWrite))) throw Error('Invalid fresh input billing');
      const inputRate = e.freshInputBilling === 'cache-write' ? e.rates.cacheWrite : e.rates.input;
      cost = mix.cache * e.rates.cache + mix.input * inputRate + mix.output * e.rates.output;
      if (!positive(cost)) throw Error('Free or unknown quota must not create a finite credit point');
      const credits = Math.min(e.monthlyCreditsUsd, plan.sharedCreditsUsd ?? Infinity);
      tokens = credits / cost * 1e6;
      listPrice = { cached: e.rates.cache, input: inputRate, output: e.rates.output, currency: 'USD' };
      dRatio = feeUsdExact / credits;
      windows = plan.pool === 'proportional' ? {fiveHour:Number((credits*plan.poolFractions.fiveHour).toFixed(8)),weekly:Number((credits*plan.poolFractions.weekly).toFixed(8))} : null;
      note = {
        zh: `套餐月费 $${feeUsdDisplay}；模型月信用额度 $${e.monthlyCreditsUsd}${plan.sharedCreditsUsd ? `，套餐共享月池上限 $${plan.sharedCreditsUsd}` : ''}。本行按全部有效额度 $${credits} 用于该模型计算：月 token = 额度 ÷ 加权费率 × 1,000,000；真实单价 = 月费 ÷ 月 token × 1,000,000。97% 缓存读、2.5% 非缓存输入、0.5% 输出。同套餐各模型及各计费时段不可相加。${plan.note.zh} ${scope.zh} ${e.identityNote.zh}`,
        en: `Monthly fee $${feeUsdDisplay}; model credits $${e.monthlyCreditsUsd}${plan.sharedCreditsUsd ? `, capped by the $${plan.sharedCreditsUsd} shared monthly pool` : ''}. Assumes all $${credits} of effective credits go to this model. Monthly tokens = credits / weighted rate * 1,000,000; real price = fee / tokens * 1,000,000. Mix: 97% cache reads, 2.5% fresh input, 0.5% output. Models and time bands within one plan are alternatives, not additive. ${plan.note.en} ${scope.en} ${e.identityNote.en}`,
        ja: `月額料金 $${feeUsdDisplay}、モデル別月間クレジット枠 $${e.monthlyCreditsUsd}${plan.sharedCreditsUsd ? `（プラン共有月間プール上限 $${plan.sharedCreditsUsd}）` : ''}。有効枠 $${credits} をすべて本モデルに使用した場合の算出：月間トークン数 = 有効枠 ÷ 加重レート × 1,000,000、実質単価 = 月額料金 ÷ 月間トークン数 × 1,000,000。負荷構成はキャッシュ読込 97%・通常入力 2.5%・出力 0.5%。同一プラン内のモデル別・時間帯別枠は排他的で合算できません。${plan.note.ja ?? plan.note.en}${scope.ja ?? scope.en ? ` ${scope.ja ?? scope.en}` : ''} ${e.identityNote.ja ?? e.identityNote.en}`,
      };
      if (plan.pool === 'proportional') {
        const five=windows.fiveHour, week=windows.weekly;
        note.zh += ` 仅使用本模型时，5 小时使用价值上限 $${five}、7 天上限 $${week}；混用按各模型月额度占比共同扣减，不是各自独立美元池。`;
        note.en += ` Using only this model, the usage-value caps are $${five} per 5 hours and $${week} per 7 days; mixed models draw proportional shares of one allowance, not independent dollar pools.`;
        note.ja += ` 本モデルのみを使用した場合の利用価値上限は 5 時間あたり $${five}・7 日間あたり $${week} です。複数モデルを併用する場合は各モデルの月間枠の割合に応じて共通プールから消費され、独立したドル枠ではありません。`;
      }
    }
    if (e.promoCondition === 'capacity-limited') {
      note.zh += ' 加额仅在容量允许期间有效，官方未公布固定截止日期；这是核验日额度，不是永久保证。';
      note.en += ' Boosted credits apply only while capacity lasts. No fixed end date is published; this is the allowance observed on the review date, not a permanent guarantee.';
      note.ja += ' 増量クレジットはシステム容量に余裕がある期間のみ有効で、固定の終了日は公表されていません。確認日時点の観測枠であり、恒久的な保証ではありません。';
    }
    const activeRates = isCreditsPool ? e.creditRates : e.rates;
    if (e.freshInputBilling === 'cache-write') {
      note.zh += ` 采用缓存写入场景：2.5% 新输入全部按写入费率 $${activeRates.cacheWrite}/百万 token 计算，替代普通输入费率，不重复收费。`;
      note.en += ` Cache-write scenario: all 2.5% fresh input is billed at $${activeRates.cacheWrite}/MTok, replacing ordinary input rather than adding both rates.`;
      note.ja += ` キャッシュ書き込み前提：2.5% の新規入力はすべて書き込み単価 $${activeRates.cacheWrite}/MTok で計算し、通常入力料金と重複加算しません。`;
    } else if (activeRates?.cacheWrite != null) {
      note.zh += ' 缓存写入与普通输入同价，互斥计费，不重复相加。';
      note.en += ' Cache writes and fresh input have equal rates and are mutually exclusive, not additive.';
      note.ja += ' キャッシュ書き込みと通常入力は同単価かつ排他課金であり、重複加算されません。';
    }
    const label = scope.en ? `${plan.name} · ${scope.en}` : plan.name;
    const modelDisplay = plan.generation && /^v\d+$/i.test(plan.generation) ? `${model.name} (${plan.generation})` : model.name;
    generated.push({ id, plan_id:plan.id, plan:label, plan_en:label, model:model.id, model_display:modelDisplay,
      vendor:model.maker, channel:plan.channel, label:`${modelDisplay} · ${label}`, billing:'subscription',
      ...(plan.pool === 'proportional' ? {quota_pool:'proportional',quota_pool_fractions:{...plan.poolFractions},
        single_model_window_usd:windows} : {}),
      price_origin:'maintained-plan', plan_gen:plan.generation ?? '', price_usd:feeUsdDisplay,
      original_price:isCny ? plan.monthlyLocalPrice : feeUsdDisplay, currency:isCny ? 'CNY' : 'USD', monthly_tokens:tokens, monthly_yi:tokens / 1e8,
      real_usd_per_mtok:feeUsdExact / tokens * 1e6, list_blended_usd_per_mtok:cost,
      list_price:listPrice,
      workload:'standard', d:dRatio, confidence:plan.confidence ?? 'medium', tier:'main', unmetered:false,
      promo_until:e.promoUntil ?? null, data_date:e.checkedAt, data_date_kind:'official', source:e.source, source_en:e.source,
      ...(e.promoCondition ? {promo_condition:e.promoCondition} : {}),
      note:note.zh, note_en:note.en, note_ja:note.ja,
      evidence:[{label:'Plan pricing and limits',url:e.source},{label:'Served model identity',url:e.identitySource},
        ...(e.promoSource ? [{label:'Conditional promotion terms',url:e.promoSource}] : []),
        {label:'Reviewed coding plan records',url:'/data/coding-plans.json'},
        ...(manifest.evidenceFiles.filter(f=>f.includes(e.checkedAt)).length
          ? manifest.evidenceFiles.filter(f=>f.includes(e.checkedAt))
          : manifest.evidenceFiles.slice(-1)).map(f=>({label:'Archived official observations',url:`/data/evidence/coding-plans-${f}`}))] });
  }
  // Removed endpoints have no replacement. Archive only the reviewed upstream
  // snapshot and require a new decision if its identity or observation changes.
  const retired=new Set();
  for(const entry of manifest.retiredUpstream??[]){
    const row=data.points.find(p=>p.id===entry.id);
    if(!row || row.billing!=='subscription' || row.model!==entry.model || row.data_date!==entry.expectedDate ||
       !validDate(entry.checkedAt) || !https(entry.source) || row.data_date>entry.checkedAt ||
       replacements.has(entry.id) || ids.has(entry.id)) throw Error('Retired endpoint needs review: '+entry.id);
    replacements.add(entry.id);
    retired.add(entry.id);
  }
  const supersededPoints = data.points.filter(p => replacements.has(p.id));
  const points = data.points.filter(p => !replacements.has(p.id));
  if (points.some(p => ids.has(p.id))) throw Error('Coding plan point would overwrite an unreviewed record');
  // Old Ollama and Cursor samples remain available, explicitly distinguished
  // from current plan generations. The originals remain in the archive.
  const legacyIds = new Set(manifest.legacyPlanIds ?? []);
  const active = points.map(p => {
    if (!legacyIds.has(p.plan_id)) return p;
    supersededPoints.push(p);
    return {...p,plan:`${p.plan} (Legacy)`,plan_en:`${p.plan_en ?? p.plan} (Legacy)`,plan_gen:'legacy'};
  });
  const currentPoints = [...active,...generated];
  const pointModels = new Map(currentPoints.map(p=>[p.id,p.model]));
  const configModels = new Map(data.configurations.map(c=>[c.configuration_id,c.model]));
  const changedModels = new Set(data.points.filter(p=>pointModels.has(p.id) && pointModels.get(p.id)!==p.model).map(p=>p.id));
  // Stable point URLs may survive an announced checkpoint upgrade. Old scores
  // cannot follow that ID onto the new served model. The original mappings
  // remain in the unmodified upstream benchmark download.
  const mappings = data.mappings.filter(m=>!retired.has(m.point_id) && (!changedModels.has(m.point_id) ||
    pointModels.get(m.point_id) === configModels.get(m.configuration_id)));
  return {...data,points:currentPoints,mappings,supersededPoints,
    codingPlanUpdatedAt:manifest.entries.map(e=>e.checkedAt).sort().at(-1),codingPlanReviews:manifest.reviews ?? []};
}
