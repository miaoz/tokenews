// Reviewed sample extrapolations, deliberately separate from official credit pools.
// This adapter never changes upstream records or treats an estimate as a guarantee.
export function mergeSubscriptionEstimates(data, manifest) {
  const fail = message => { throw Error(`Subscription estimate review required: ${message}`); };
  const date = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
  const text = s => typeof s === 'string' && s.trim().length > 0;
  const bilingual = v => v && text(v.en) && text(v.zh) && (v.ja === undefined || text(v.ja));
  const positive = n => typeof n === 'number' && Number.isFinite(n) && n > 0;
  const nonNeg = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;
  const https = s => { try { return typeof s === 'string' && new URL(s).protocol === 'https:'; } catch { return false; } };
  if (manifest?.version !== 1 || !date(manifest.checkedAt) || !Array.isArray(manifest.entries) ||
      !Array.isArray(manifest.archivedPointIds) || !Array.isArray(manifest.evidenceFiles) || !manifest.evidenceFiles.length ||
      manifest.evidenceFiles.some(f=>typeof f !== 'string' || !/^evidence-\d{4}-\d{2}-\d{2}\.json$/.test(f)) ||
      new Set(manifest.evidenceFiles).size !== manifest.evidenceFiles.length) fail('invalid manifest');
  const mix = data.conventions?.anthropicTokenMix;
  if (mix?.cache !== .97 || mix.cacheWrite !== .025 || mix.output !== .005 || data.conventions.monthWeeks !== 4) fail('normalization conventions changed');
  const ids = new Set(data.points.map(p=>p.id));
  if (ids.size !== data.points.length) fail('duplicate input point IDs');
  const models = new Map(data.models.map(m=>[m.id,m]));
  const archives = [], archiveIds = new Set();
  for (const a of manifest.archivedPointIds) {
    if (!text(a.id) || !models.has(a.model) || !date(a.latestSampleDate) || a.latestSampleDate > manifest.checkedAt || !bilingual(a.reason) || !positive(a.expectedMonthlyTokens) || !positive(a.expectedPriceUsdPerMillion) || archiveIds.has(a.id)) fail('invalid archive request');
    const point = data.points.find(p=>p.id===a.id);
    if (!point || point.model !== a.model || !date(point.data_date) || point.data_date > a.latestSampleDate || point.monthly_tokens !== a.expectedMonthlyTokens || point.real_usd_per_mtok !== a.expectedPriceUsdPerMillion) fail(`archive identity/date changed: ${a.id}`);
    if ((data.supersededPoints ?? []).some(p=>p.id===a.id)) fail(`archive ID collision: ${a.id}`);
    archiveIds.add(a.id); archives.push(point);
  }
  // Pool by consumed weekly percentage points before deriving sibling models.
  // Preserve the original row for audit and the stable active ID for mappings.
  for (const s of manifest.weeklySamples ?? []) {
    const p = data.points.find(p=>p.id===s.id);
    if (!p || p.billing!=='subscription' || p.id!==p.plan_id+'::'+p.model || p.data_date!==s.expectedDate || p.monthly_tokens!==s.expectedTokens ||
        archiveIds.has(s.id) || (data.supersededPoints ?? []).some(a=>a.id===s.id) ||
        !date(s.start) || !date(s.end) || s.start>s.end || s.end>manifest.checkedAt ||
        !['medium','high'].includes(s.confidence) || !bilingual(s.note) ||
        !Array.isArray(s.segments) || !s.segments.length || s.segments.some(a=>!positive(a.pp)||a.pp>100||!positive(a.worthUsd)) ||
        !s.sources?.length || s.sources.some(a=>!https(a.url)||!text(a.label))) fail(`invalid weekly sample: ${s.id}`);
    const gem = data.conventions.geminiTokenMix;
    const rates = p.list_price;
    const blend = p.workload==='gemini' && gem?.cache===.94 && gem.input===.055 && gem.output===.005
      ? gem.cache*rates.cached + gem.input*rates.input + gem.output*rates.output
      : p.workload==='anthropic' && positive(s.cacheWrite)
        ? mix.cache*rates.cached + mix.cacheWrite*s.cacheWrite + mix.output*rates.output : null;
    if (!positive(blend) || Math.abs(blend-s.expectedBlend)>1e-9 || !positive(s.expectedBlend)) fail(`sample pricing changed: ${s.id}`);
    const pp = s.segments.reduce((n,a)=>n+a.pp,0);
    const total = s.segments.reduce((n,a)=>n+a.worthUsd,0);
    const worth = total * 100 / pp * data.conventions.monthWeeks;
    const mt = worth / blend;
    const formula = `$${total.toFixed(6)} ÷ ${pp}% × 4 ÷ $${blend.toFixed(4)}/MTok ≈ ${mt.toFixed(1)} MTok`;
    const zh = `${s.note.zh} 按四周折算每月用量，${formula}。`;
    const en = `${s.note.en} Four-week equivalent of weekly usage, ${formula}.`;
    const ja = `${s.note.ja ?? s.note.en} 4週間換算で ${formula}。`;
    const row = {...p, monthly_tokens:mt*1e6, monthly_yi:mt/100, real_usd_per_mtok:p.price_usd/mt,
      list_blended_usd_per_mtok:blend, d:p.price_usd/worth, confidence:s.confidence,
      data_date:s.start+'~'+s.end, data_date_kind:'sample', data_date_from:null,
      source:s.sources[0].url, source_en:s.sources[0].url, evidence:s.sources,
      note:zh, note_en:en, note_ja:ja, decision_note:undefined, decision_note_en:undefined, decision_note_ja:undefined};
    archives.push(p);
    data = {...data,points:data.points.map(a=>a===p ? row : a)};
  }
  const activePoints = data.points.filter(p=>!archiveIds.has(p.id));
  const pairs = new Set(activePoints.map(p=>`${p.plan_id ?? p.id.split('::')[0]}::${p.model}`));
  const added = [];
  for (const e of [...manifest.entries,...factoryEstimates(data,manifest.factory,fail)]) {
    const c=e.calibration, rates=e.rates, model=models.get(e.model);
    if (!text(e.id) || !text(e.planId) || !text(e.name) || !text(e.sampleFrom) || !model || !positive(e.monthlyUsd) ||
        (e.channel !== undefined && (!text(e.channel) || e.channel !== e.channel.trim())) ||
        (e.promoUntil !== undefined && !date(e.promoUntil)) ||
        !['low','medium'].includes(e.confidence) || !date(e.sampleDate) || e.sampleDate > manifest.checkedAt || !bilingual(e.note) ||
        !Array.isArray(e.upstreamPlanIds) || !e.upstreamPlanIds.length || e.upstreamPlanIds.some(p=>!text(p) || p !== p.trim()) || new Set(e.upstreamPlanIds).size !== e.upstreamPlanIds.length ||
        !Array.isArray(e.sources) || !e.sources.length || e.sources.some(s=>!text(s.label)||!https(s.url))) fail(`invalid entry provenance: ${e.id}`);
    if (activePoints.some(p=>p.model===e.model && (e.upstreamPlanIds.includes(p.plan_id) || e.upstreamPlanIds.includes(p.id.split('::')[0])))) fail(`upstream plan sample requires review: ${e.id}`);
    const pair=`${e.planId}::${e.model}`;
    if (ids.has(e.id) || (data.supersededPoints ?? []).some(p=>p.id===e.id) || pairs.has(pair)) fail(`point or plan/model collision: ${e.id}`);
    ids.add(e.id); pairs.add(pair);

    let blend, worth, tokens, price, workload, en, zh, ja;
    if (c?.meter === 'fable-weekly') {
      if (!positive(c.sampleWorthUsd) || !positive(c.quotaFraction) || c.quotaFraction > 1 ||
          !positive(c.planRatio) || c.monthWeeks !== 4 || (c.planRatio !== 1 && e.confidence !== 'low')) fail(`invalid calibration: ${e.id}`);
      // A Fable sub-meter already includes its cap; no second 50% adjustment.
      if (Object.keys(c).some(k=>!['sampleWorthUsd','quotaFraction','meter','planRatio','monthWeeks'].includes(k))) fail(`unreviewed calibration field: ${e.id}`);
      if (!rates || rates.cache !== .2 || rates.input !== 8 || rates.cacheWrite !== 10 || rates.output !== 40 || Object.keys(rates).some(k=>!['cache','input','cacheWrite','output'].includes(k))) fail(`rates need review: ${e.id}`);
      blend=mix.cache*rates.cache + mix.cacheWrite*rates.cacheWrite + mix.output*rates.output;
      worth=c.sampleWorthUsd / c.quotaFraction * c.monthWeeks * c.planRatio;
      const monthlyMt=worth/blend;
      tokens=monthlyMt*1e6; price=e.monthlyUsd/monthlyMt; workload='anthropic';
      en=`Sample-based quota estimate, not an official or guaranteed allowance. Fable weekly sub-meter already includes its allocation cap; no additional halving. Monthly normalized tokens = sample API worth $${c.sampleWorthUsd} / ${c.quotaFraction} × ${c.monthWeeks} weeks × plan ratio ${c.planRatio} / $${blend}/MTok × 1,000,000. Anthropic comparison mix: 97% cache reads, 2.5% 5-minute cache writes, 0.5% output; not raw tokens. Session limits, resets and cross-plan charging can reduce usable quota. ${e.note.en}`;
      zh=`基于样本推算的额度，不是官方或保证额度。Fable 子周表已含分配上限，不再次折半。月标准 token = 样本 API 价值 $${c.sampleWorthUsd} ÷ ${c.quotaFraction} × ${c.monthWeeks} 周 × 套餐倍率 ${c.planRatio} ÷ $${blend}/MTok × 1,000,000。Anthropic 比较负载：97% 缓存读、2.5% 五分钟缓存写、0.5% 输出；不是原始 token。会话限制、重置及跨套餐扣费差异可能降低实际可用量。${e.note.zh}`;
      ja=`サンプルに基づく上限推計であり、公式または保証された利用枠ではありません。Fable の週間サブメーターには割り当て上限が含まれているため、重ねて半減しません。月間標準換算トークン数 = サンプル API 相当額 $${c.sampleWorthUsd} ÷ ${c.quotaFraction} × ${c.monthWeeks} 週 × プラン倍率 ${c.planRatio} ÷ $${blend}/MTok × 1,000,000。Anthropic 比較負荷：キャッシュ読込 97%・5分キャッシュ書込 2.5%・出力 0.5%（生トークンではありません）。セッション制限やリセット、プラン横断課金により実際の利用可能量は下がる場合があります。${e.note.ja ?? e.note.en}`;
    } else if (c?.meter === 'factory') {
      const anchor = data.points.find(p=>p.id===c.anchorPointId);
      if (anchor?.channel!=='Factory' || anchor.model!=='claude-opus-5.5' || anchor.data_date_kind!=='sample' ||
          e.channel!=='Factory' || e.confidence!=='low' || !positive(c.multiplier) ||
          (e.planId==='droid_plus' ? anchor.plan_id!=='droid_pro' : anchor.plan_id!==e.planId || anchor.price_usd!==e.monthlyUsd))
        fail(`invalid Factory anchor: ${e.id}`);
      const ratio=e.planId==='droid_plus' ? 5 : 1;
      tokens=anchor.monthly_tokens*ratio*1.6/c.multiplier;
      price=e.monthlyUsd*1e6/tokens;
      workload=anchor.workload;
      blend=null;
      const formula=`${anchor.plan} Opus 5.5 (${anchor.monthly_tokens/1e6}M) × ${ratio} × 1.6 ÷ ${c.multiplier}`;
      en=`Estimated from Factory usage multipliers, ${formula}. ${e.note.en}`;
      zh=`按 Factory 模型消耗倍率估算，${formula}。${e.note.zh}`;
      ja=`Factory の消費倍率による推計、${formula}。${e.note.ja}`;
    } else if (c?.meter === 'm4-raw-week') {
      if (e.model!=='minimax-m4' || e.confidence!=='low' || !positive(c.weeklyTokens) || !positive(c.planRatio) ||
          Object.keys(c).some(k=>!['meter','weeklyTokens','planRatio'].includes(k)) ||
          ![rates?.input,rates?.cache,rates?.output].every(positive)) fail(`invalid raw sample: ${e.id}`);
      tokens=c.weeklyTokens*data.conventions.monthWeeks*c.planRatio;
      workload='measured';
      price=e.monthlyUsd*1e6/tokens;
      // The report has no cache split. Do not imply a known API-equivalent value.
      blend=null;
      const calc=`${c.weeklyTokens/1e6}M × 4 × ${c.planRatio.toFixed(3)} ≈ ${(tokens/1e6).toFixed(0)}M`;
      en=`${e.note.en} Estimated raw tokens per four weeks, ${calc}.`;
      zh=`${e.note.zh} 四周原始 token 估算为 ${calc}。`;
      ja=`${e.note.ja ?? e.note.en} 4週間の生トークン推計は ${calc}。`;
    } else if (c?.meter === 'kimi-monthly') {
      // These are monthly quota fractions per million tokens, not API rates.
      const mix=data.conventions.standardTokenMix;
      if (e.model!=='kimi-k3.2-flash' || rates!=null || e.freshInputBilling!=null ||
          ![c.cache,c.input,c.output,c.planRatio].every(positive) ||
          [c.cache,c.input,c.output].some(n=>n>1) ||
          Object.keys(c).some(k=>!['meter','cache','input','output','planRatio'].includes(k)) ||
          (e.planId==='kimi_allegretto_cn' ? c.planRatio!==1 : e.confidence!=='low') ||
          mix?.cache!==.97 || mix.input!==.025 || mix.output!==.005)
        fail(`invalid Kimi monthly fractions: ${e.id}`);
      const fraction=mix.cache*c.cache+mix.input*c.input+mix.output*c.output;
      tokens=1e6*c.planRatio/fraction;
      price=e.monthlyUsd*1e6/tokens;
      workload='standard';
      blend=null;
      const formula=`${c.planRatio} ÷ (0.97 × ${c.cache} + 0.025 × ${c.input} + 0.005 × ${c.output}) ≈ ${(tokens/1e6).toFixed(1)} MTok`;
      en=`Estimated from reported Allegretto monthly quota fractions per million cache reads, fresh input and output tokens. ${formula}. ${e.note.en}`;
      zh=`按 Allegretto 每百万缓存读、新输入和输出 token 各自消耗的月额度比例估算。每月 ${formula}。${e.note.zh}`;
      ja=`Allegretto でのキャッシュ読込・新規入力・出力各100万トークンの月枠消費率から推計。月間 ${formula}。${e.note.ja ?? e.note.en}`;
    } else if (c?.meter === 'anchor-pool') {
      const std = data.conventions?.standardTokenMix;
      if (std?.cache !== .97 || std.input !== .025 || std.output !== .005) fail('normalization conventions changed');
      const workloadMix = c.workloadMix ?? 'standard';
      if (!['standard','lowCache','gemini','geminiHelium'].includes(workloadMix)) fail(`invalid workloadMix: ${e.id}`);
      const lowMix = workloadMix === 'lowCache' ? data.conventions?.lowCacheTokenMix : null;
      if (workloadMix === 'lowCache' && (lowMix?.cache !== .85 || lowMix.input !== .145 || lowMix.output !== .005)) fail('normalization conventions changed');
      const gemMix = workloadMix === 'gemini' ? data.conventions?.geminiTokenMix : null;
      if (workloadMix === 'gemini' && (gemMix?.cache !== .94 || gemMix.input !== .055 || gemMix.output !== .005)) fail('normalization conventions changed');
      const heliumMix = workloadMix === 'geminiHelium' ? data.conventions?.geminiHeliumTokenMix : null;
      if (workloadMix === 'geminiHelium' && (heliumMix?.cache !== .9 || heliumMix.input !== .095 || heliumMix.output !== .005)) fail('normalization conventions changed');
      const mixSpec = workloadMix === 'lowCache' ? lowMix : workloadMix === 'gemini' ? gemMix : workloadMix === 'geminiHelium' ? heliumMix : std;
      if (e.confidence !== 'low' || !text(c.anchorPointId) || !positive(c.planRatio) || !['worth-ratio','same-token-carry'].includes(c.anchorMode)) fail(`invalid calibration: ${e.id}`);
      const allowedCal = c.anchorMode === 'worth-ratio'
        ? ['meter','anchorMode','anchorPointId','planRatio','anchorRates','workloadMix']
        : ['meter','anchorMode','anchorPointId','planRatio','workloadMix'];
      if (Object.keys(c).some(k=>!allowedCal.includes(k))) fail(`unreviewed calibration field: ${e.id}`);
      const anchor = data.points.find(p=>p.id===c.anchorPointId);
      if (!anchor || archiveIds.has(anchor.id) || anchor.billing !== 'subscription' || anchor.vendor !== model.maker || !positive(anchor.monthly_tokens))
        fail(`invalid anchor point: ${e.id}`);
      if (workloadMix !== 'standard' && anchor.workload !== workloadMix) fail(`anchor workload mismatch: ${e.id}`);
      if (!rates || !nonNeg(rates.cache) || !nonNeg(rates.input) || !nonNeg(rates.output) ||
          (rates.cacheWrite !== undefined && !positive(rates.cacheWrite)) ||
          Object.keys(rates).some(k=>!['cache','input','cacheWrite','output'].includes(k))) fail(`rates need review: ${e.id}`);
      const usesWrite = e.freshInputBilling === 'cache-write';
      if (e.freshInputBilling !== undefined && (!usesWrite || workloadMix !== 'standard')) fail(`invalid freshInputBilling: ${e.id}`);
      if (usesWrite ? !positive(rates.cacheWrite) : rates.cacheWrite !== undefined) fail(`cacheWrite mismatch: ${e.id}`);
      blend = mixSpec.cache * rates.cache + mixSpec.input * (usesWrite ? rates.cacheWrite : rates.input) + mixSpec.output * rates.output;
      if (!positive(blend)) fail(`non-positive target blend: ${e.id}`);
      const mixEn = workloadMix === 'lowCache' ? '85%/14.5%/0.5% low-cache mix' : workloadMix === 'gemini' ? '94%/5.5%/0.5% Gemini workload mix' : workloadMix === 'geminiHelium' ? '90%/9.5%/0.5% Gemini Helium workload mix' : '97%/2.5%/0.5% standard mix';
      const mixZh = workloadMix === 'lowCache' ? '85%/14.5%/0.5% 低缓存负载' : workloadMix === 'gemini' ? '94%/5.5%/0.5% Gemini 负载' : workloadMix === 'geminiHelium' ? '90%/9.5%/0.5% Gemini Helium 负载' : '97%/2.5%/0.5% 标准负载';
      const mixJa = workloadMix === 'lowCache' ? '85%/14.5%/0.5% 低キャッシュ負荷' : workloadMix === 'gemini' ? '94%/5.5%/0.5% Gemini 負荷' : workloadMix === 'geminiHelium' ? '90%/9.5%/0.5% Gemini Helium 負荷' : '97%/2.5%/0.5% 標準負荷';
      if (c.anchorMode === 'worth-ratio') {
        const ar = c.anchorRates;
        if (!ar || !nonNeg(ar.cache) || !nonNeg(ar.input) || !nonNeg(ar.output) || Object.keys(ar).some(k=>!['cache','input','output'].includes(k))) fail(`anchor rates need review: ${e.id}`);
        const anchorBlend = mixSpec.cache * ar.cache + mixSpec.input * ar.input + mixSpec.output * ar.output;
        if (!positive(anchorBlend)) fail(`non-positive anchor blend: ${e.id}`);
        worth = (anchor.monthly_tokens / 1e6) * anchorBlend * c.planRatio;
        const monthlyMt = worth / blend;
        tokens = monthlyMt * 1e6; price = e.monthlyUsd / monthlyMt;
        en = `Conservative pool-derived quota estimate (not directly measured for this model or guaranteed). Anchored to ${c.anchorPointId} (${(anchor.monthly_tokens/1e8).toFixed(2)}×10⁸ tokens/mo × $${anchorBlend.toFixed(5)}/MTok × plan ratio ${c.planRatio} = $${worth.toFixed(2)}/mo API worth) divided by $${blend.toFixed(5)}/MTok under the ${mixEn}. ${e.note.en}`;
        zh = `保守合池折算估算额度（非本模型直接实测，亦非官方保证）。以 ${c.anchorPointId} 为锚点（月 ${(anchor.monthly_tokens/1e8).toFixed(2)} 亿 tokens × $${anchorBlend.toFixed(5)}/MTok × 套餐倍率 ${c.planRatio} = 月 $${worth.toFixed(2)} API 价值），按 ${mixZh}除以本模型参考价 $${blend.toFixed(5)}/MTok 折算。${e.note.zh}`;
        ja = `共有プール換算に基づく保守的な上限推計（本モデルの直接実測値でも公式保証でもありません）。基準点 ${c.anchorPointId}（月 ${(anchor.monthly_tokens/1e8).toFixed(2)} 億トークン × $${anchorBlend.toFixed(5)}/MTok × プラン倍率 ${c.planRatio} = 月額 $${worth.toFixed(2)} の API 相当価値）を ${mixJa}のもとで本モデルの参考単価 $${blend.toFixed(5)}/MTok で割って算出しています。${e.note.ja ?? e.note.en}`;
      } else {
        tokens = anchor.monthly_tokens * c.planRatio;
        const monthlyMt = tokens / 1e6;
        worth = monthlyMt * blend;
        price = e.monthlyUsd / monthlyMt;
        const writeMinutes=model.maker==='Anthropic'?5:30;
        const carryMixEn = workloadMix === 'lowCache' ? '85% cache reads, 14.5% fresh input, 0.5% output' : workloadMix === 'gemini' ? '94% cache reads, 5.5% fresh input, 0.5% output' : workloadMix === 'geminiHelium' ? '90% cache reads, 9.5% fresh input, 0.5% output' : `97% cache reads, 2.5% ${usesWrite ? writeMinutes+'m cache writes' : 'fresh input'}, 0.5% output`;
        const carryMixZh = workloadMix === 'lowCache' ? '85% 缓存读、14.5% 新输入、0.5% 输出' : workloadMix === 'gemini' ? '94% 缓存读、5.5% 新输入、0.5% 输出' : workloadMix === 'geminiHelium' ? '90% 缓存读、9.5% 新输入、0.5% 输出' : `97% 缓存读、2.5% ${usesWrite ? writeMinutes+' 分钟缓存写' : '新输入'}、0.5% 输出`;
        const carryMixJa = workloadMix === 'lowCache' ? 'キャッシュ読込 85%・通常入力 14.5%・出力 0.5%' : workloadMix === 'gemini' ? 'キャッシュ読込 94%・通常入力 5.5%・出力 0.5%' : workloadMix === 'geminiHelium' ? 'キャッシュ読込 90%・通常入力 9.5%・出力 0.5%' : `キャッシュ読込 97%・${usesWrite ? writeMinutes+'分キャッシュ書込' : '通常入力'} 2.5%・出力 0.5%`;
        en = `Conservative token-carry quota estimate (not directly measured for this model or guaranteed). Carries over ${c.anchorPointId} (${(anchor.monthly_tokens/1e8).toFixed(2)}×10⁸ tokens/mo × plan ratio ${c.planRatio}) without assuming any extra allowance from API price cuts. Reference mix: ${carryMixEn} ($${blend.toFixed(5)}/MTok). ${e.note.en}`;
        zh = `保守沿用 token 量估算额度（非本模型直接实测，亦非官方保证）。沿用同系列锚点 ${c.anchorPointId}（月 ${(anchor.monthly_tokens/1e8).toFixed(2)} 亿 tokens × 套餐倍率 ${c.planRatio}），不额外计入降价红利。参考负载：${carryMixZh}（$${blend.toFixed(5)}/MTok）。${e.note.zh}`;
        ja = `トークン数の引き継ぎに基づく保守的な上限推計（本モデルの直接実測値でも公式保証でもありません）。基準点 ${c.anchorPointId}（月 ${(anchor.monthly_tokens/1e8).toFixed(2)} 億トークン × プラン倍率 ${c.planRatio}）をそのまま引き継ぎ、API 値下げによる増加分は仮定しません。参考負荷：${carryMixJa}（$${blend.toFixed(5)}/MTok）。${e.note.ja ?? e.note.en}`;
      }
      workload = workloadMix === 'standard' ? (usesWrite ? (model.maker==='Anthropic'?'anthropic':'cacheWrite') : 'standard') : workloadMix;
    } else if (c?.meter === 'codex-window' || c?.meter === 'codex-week') {
      const std = data.conventions.standardTokenMix;
      const weekly = c.meter==='codex-week';
      if (model.maker!=='OpenAI' || e.confidence!=='low' || e.freshInputBilling!=='cache-write' ||
          ![rates?.cache,rates?.input,rates?.cacheWrite,rates?.output,c.windowUsd,c.weeklyUsd].every(positive) ||
          (weekly ? c.weeklyShare!==undefined || c.windowUsd>c.weeklyUsd :
            !positive(c.weeklyShare) || c.weeklyShare>1 || c.weeklyUsd>c.windowUsd/c.weeklyShare) ||
          Object.keys(c).some(k=>!['meter','windowUsd','weeklyShare','weeklyUsd'].includes(k)) ||
          std?.cache!==.97 || std.input!==.025 || std.output!==.005) fail(`invalid Codex window: ${e.id}`);
      blend=std.cache*rates.cache+std.input*rates.cacheWrite+std.output*rates.output;
      worth=c.weeklyUsd*data.conventions.monthWeeks;
      tokens=worth/blend*1e6;
      price=e.monthlyUsd*1e6/tokens;
      workload='cacheWrite';
      const prefix=weekly?'':`$${c.windowUsd} ÷ ${c.weeklyShare*100}% ≈ $${(c.windowUsd/c.weeklyShare).toFixed(2)} → `;
      const formula=`${prefix}$${c.weeklyUsd} × 4 ÷ $${blend.toFixed(3)}/MTok ≈ ${(tokens/1e6).toFixed(1)} MTok`;
      en=`Four-week estimate from ${weekly?'reported weekly usage':'one reported 5-hour window'}, ${formula}. ${e.note.en}`;
      zh=`按用户报告的${weekly?'周用量':' 5 小时窗口'}估算四周用量，${formula}。${e.note.zh}`;
      ja=`利用者の${weekly?'週間利用量':'5時間枠'}に基づく4週間の推計は ${formula}。${e.note.ja ?? e.note.en}`;
    } else if (c?.meter === 'direct-weekly') {
      if (!positive(c.weeklyWorthUsd) || c.monthWeeks !== 4 || !['standard','lowCache','gemini'].includes(c.workloadMix)) fail(`invalid calibration: ${e.id}`);
      if (Object.keys(c).some(k=>!['meter','weeklyWorthUsd','monthWeeks','workloadMix'].includes(k))) fail(`unreviewed calibration field: ${e.id}`);
      if (e.freshInputBilling !== undefined) fail(`invalid freshInputBilling: ${e.id}`);
      if (!rates || !nonNeg(rates.cache) || !nonNeg(rates.input) || !nonNeg(rates.output) || Object.keys(rates).some(k=>!['cache','input','output'].includes(k))) fail(`rates need review: ${e.id}`);
      const std = data.conventions?.standardTokenMix, low = data.conventions?.lowCacheTokenMix, gem = data.conventions?.geminiTokenMix;
      if (c.workloadMix === 'lowCache' ? (low?.cache !== .85 || low.input !== .145 || low.output !== .005)
        : c.workloadMix === 'gemini' ? (gem?.cache !== .94 || gem.input !== .055 || gem.output !== .005)
        : (std?.cache !== .97 || std.input !== .025 || std.output !== .005)) fail('normalization conventions changed');
      const mixSpec = c.workloadMix === 'lowCache' ? low : c.workloadMix === 'gemini' ? gem : std;
      blend = mixSpec.cache * rates.cache + mixSpec.input * rates.input + mixSpec.output * rates.output;
      if (!positive(blend)) fail(`non-positive target blend: ${e.id}`);
      worth = c.weeklyWorthUsd * c.monthWeeks;
      const monthlyMt = worth / blend;
      tokens = monthlyMt * 1e6; price = e.monthlyUsd / monthlyMt; workload = c.workloadMix;
      const mixEn = c.workloadMix === 'lowCache' ? '85%/14.5%/0.5% low-cache mix' : c.workloadMix === 'gemini' ? '94%/5.5%/0.5% Gemini workload mix' : '97%/2.5%/0.5% standard mix';
      const mixZh = c.workloadMix === 'lowCache' ? '85%/14.5%/0.5% 低缓存负载' : c.workloadMix === 'gemini' ? '94%/5.5%/0.5% Gemini 负载' : '97%/2.5%/0.5% 标准负载';
      const mixJa = c.workloadMix === 'lowCache' ? '85%/14.5%/0.5% 低キャッシュ負荷' : c.workloadMix === 'gemini' ? '94%/5.5%/0.5% Gemini 負荷' : '97%/2.5%/0.5% 標準負荷';
      en = `Sample-based weekly quota estimate, not an official or guaranteed allowance. Monthly normalized tokens = weekly API worth $${c.weeklyWorthUsd} × ${c.monthWeeks} weeks / $${blend.toFixed(5)}/MTok × 1,000,000 under the ${mixEn}. ${e.note.en}`;
      zh = `基于周度实测样本的推算额度，不是官方或保证额度。月标准 token = 周 API 等价 $${c.weeklyWorthUsd} × ${c.monthWeeks} 周 ÷ $${blend.toFixed(5)}/MTok × 1,000,000（${mixZh}）。${e.note.zh}`;
      ja = `週間実測サンプルに基づく推計上限であり、公式または保証された利用枠ではありません。月間標準換算トークン数 = 週間 API 相当額 $${c.weeklyWorthUsd} × ${c.monthWeeks} 週 ÷ $${blend.toFixed(5)}/MTok × 1,000,000（${mixJa}）。${e.note.ja ?? e.note.en}`;
    } else {
      fail(`invalid calibration: ${e.id}`);
    }

    if (![tokens,price].every(positive) || (blend!==null && !positive(worth))) fail(`non-finite derived value: ${e.id}`);
    const local=localPlanPrice(data,e);
    added.push({id:e.id,plan_id:e.planId,plan:e.name,plan_en:e.name,model:e.model,model_display:model.name,
      vendor:model.maker,channel:e.channel??model.maker,label:`${model.name} · ${local.plan??e.name}`,billing:'subscription',
      price_origin:'maintained-estimate',quota_is_estimated:true,confidence:e.confidence,tier:'main',
      price_usd:e.monthlyUsd,original_price:e.monthlyUsd,currency:'USD',monthly_tokens:tokens,monthly_yi:tokens/1e8,
      real_usd_per_mtok:price,list_blended_usd_per_mtok:blend,list_price:rates ? {cached:rates.cache,input:rates.input,output:rates.output,currency:'USD'} : null,
      ...local,
      workload,d:blend===null ? null : e.monthlyUsd/worth,unmetered:false,promo_until:e.promoUntil??null,
      data_date:e.sampleDate,data_date_kind:'derived',data_date_from:e.sampleFrom,
      source:e.sources[0].url,source_en:e.sources[0].url,note:zh,note_en:en,note_ja:ja,
      evidence:[...e.sources.map(s=>({...s})),...(manifest.evidenceFiles.filter(f=>f.includes(e.sampleDate)).length ? manifest.evidenceFiles.filter(f=>f.includes(e.sampleDate)) : manifest.evidenceFiles.slice(-1)).map(f=>({label:f,url:`/data/evidence/subscription-estimates-${f}`}))]});
  }
  return {...data,points:[...data.points.filter(p=>!archiveIds.has(p.id)),...added],
    mappings:data.mappings.filter(m=>!archiveIds.has(m.point_id)),
    supersededPoints:[...(data.supersededPoints ?? []),...archives],
    subscriptionEstimatesUpdatedAt:manifest.checkedAt,
    subscriptionEstimateArchiveReviews:manifest.archivedPointIds.map(a=>({...a,reason:{...a.reason}}))};
}

function localPlanPrice(data,e) {
  const sibling = data.points.find(p=>p.plan_id===e.planId && p.currency==='CNY');
  if (sibling && sibling.price_usd===e.monthlyUsd) return {
    original_price:sibling.original_price,currency:sibling.currency,local_price:sibling.local_price,
    plan:sibling.plan,plan_en:sibling.plan_en
  };
  if (e.calibration.meter==='m4-raw-week') {
    if (!(e.monthlyCny>0) || Math.abs(e.monthlyCny/data.conventions.usdPerCny-e.monthlyUsd)>.005)
      throw Error('Subscription estimate review required: M Plan currency');
    return {original_price:e.monthlyCny,currency:'CNY'};
  }
  return {};
}

function factoryEstimates(data,factory,fail) {
  if (!factory) return [];
  if (factory.multipliers['claude-opus-5.5']!==1.6) fail('Factory reference multiplier changed');
  return factory.plans.flatMap(({planId,name,monthlyUsd,models})=>{
    const anchorPointId=(planId==='droid_plus'?'droid_pro':planId)+'::claude-opus-5.5';
    const anchor=data.points.find(p=>p.id===anchorPointId);
    if (!anchor) fail('missing Factory sample');
    return models.map(model=>({
      id:'estimate:'+planId+':'+model,planId,upstreamPlanIds:[planId],name,monthlyUsd,model,
      channel:'Factory',confidence:'low',sampleDate:anchor.data_date.slice(-10),sampleFrom:anchor.label,
      calibration:{meter:'factory',anchorPointId,multiplier:factory.multipliers[model]},
      sources:factory.sources,note:planId==='droid_plus'?factory.plusNote:factory.note
    }));
  });
}
