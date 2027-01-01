import { isDeepStrictEqual } from 'node:util';
import { pageText } from './leaderboards.mjs';
import { parseArenaData } from './arena.mjs';

// Read serialized public page data as JSON, never execute source scripts.
export function flightText(html) {
  let result = '';
  for (const m of html.matchAll(/self\.__next_f\.push\((\[[\s\S]*?\])\)<\/script>/g)) {
    const chunk = JSON.parse(m[1]);
    if (chunk[0] === 1 && typeof chunk[1] === 'string') result += chunk[1];
  }
  if (!result) throw new Error('Public page JSON missing');
  return result;
}
export function jsonAt(text, start) {
  let depth = 0, quoted = false, escaped = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === '{' || c === '[') depth++;
    else if ((c === '}' || c === ']') && --depth === 0) return JSON.parse(text.slice(start, i + 1));
  }
  throw new Error('Truncated source JSON');
}
export function property(text, name) {
  const marker = `"${name}":`;
  const start = text.indexOf(marker);
  if (start < 0) throw new Error(`Source property missing: ${name}`);
  return jsonAt(text, start + marker.length);
}
const norm = value => String(value).toLowerCase().replaceAll('+', 'plus').replace(/[^a-z0-9]/g, '');
export function resolveModel(label, models, aliases = {}) {
  if (Object.hasOwn(aliases, label)) return aliases[label];
  const matches = models.filter(m => norm(m.id) === norm(label) || norm(m.name) === norm(label));
  return matches.length === 1 ? matches[0].id : null;
}
const requireRows = rows => {
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('No leaderboard rows; not evidence of no updates');
  return rows;
};
// Read a named React Flight record without evaluating page code. References
// are only followed for the specific query and effort shapes reviewed here.
function flightRecord(flight, id) {
  if (!/^[a-f0-9]+$/i.test(id)) throw Error('Invalid Flight record ID');
  const record = flight.match(new RegExp('^'+id+':(?=[{\\[])','m'));
  if (!record) throw Error('Missing Flight record '+id);
  return jsonAt(flight,record.index+record[0].length);
}
export async function fetchAuditSource(source, get) {
  const body = await get(source.url);
  if (['aa-models','aa-terminal','aa-omniscience','aa-frontiercode'].includes(source.adapter) &&
      !/"(?:modelsAndReleases|releases)":/.test(flightText(body))) {
    const releases = property(flightText(await get('https://artificialanalysis.ai/models/releases')), 'releases');
    return parseAuditSource(source.adapter, body, source.board, releases);
  }
  if (source.adapter === 'frontier-cs') {
    const match = body.match(/<script\b[^>]*src="([^"]*\/assets\/js\/fcs2-data\.js(?:\?[^"]*)?)"/i);
    if (!match) throw new Error('FrontierCS 2 data script missing');
    const dataUrl = new URL(match[1], source.url);
    if (dataUrl.origin !== new URL(source.url).origin) throw new Error('FrontierCS 2 data script cross-origin');
    return parseAuditSource(source.adapter, await get(dataUrl.href), source.board);
  }
  return parseAuditSource(source.adapter,body,source.board);
}
// Parse static JS object/array literals (unquoted keys, leading-dot decimals)
// without executing source scripts.
function jsDataLiteral(source, name) {
  const match = source.match(new RegExp(`(?:^|[;,\\s])${name}\\s*=`));
  if (!match) throw new Error(`FrontierCS 2 data missing: ${name}`);
  const start = match.index + match[0].length;
  const open = source[start];
  if (open !== '{' && open !== '[') throw new Error(`FrontierCS 2 literal invalid: ${name}`);
  let depth = 0, quoted = false, escaped = false, end = -1;
  for (let i = start; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === '{' || c === '[') depth++;
    else if ((c === '}' || c === ']') && --depth === 0) { end = i + 1; break; }
  }
  if (end < 0) throw new Error(`Truncated FrontierCS 2 literal: ${name}`);
  const raw = source.slice(start, end);
  // Normalize only outside double-quoted strings so string values stay verbatim.
  let out = '', i = 0;
  while (i < raw.length) {
    const q = raw.indexOf('"', i);
    const segEnd = q < 0 ? raw.length : q;
    const chunk = raw.slice(i, segEnd)
      .replace(/([{,]\s*)([A-Za-z_$][\w$-]*)(\s*:)/g, '$1"$2"$3')
      .replace(/(^|[:[,\s-])\.(\d)/g, '$10.$2');
    out += chunk;
    if (q < 0) break;
    let j = q + 1;
    while (j < raw.length) {
      if (raw[j] === '\\') j += 2;
      else if (raw[j] === '"') { j++; break; }
      else j++;
    }
    out += raw.slice(q, j);
    i = j;
  }
  return JSON.parse(out);
}
export function parseAuditSource(adapter, body, board, releaseDirectory) {
  const text = pageText(body);
  if (['aa-models', 'aa-terminal', 'aa-omniscience', 'aa-frontiercode'].includes(adapter)) {
    const flight = flightText(body);
    const legacy = flight.includes('"modelsAndReleases":');
    const meta = legacy ? property(flight, 'modelsAndReleases') : {releases:releaseDirectory?.map(r=>({...r,deprecated:r.isDeprecated})) ?? property(flight, 'releases')};
    const initial = requireRows(property(flight, 'initialModels'));
    const releaseByVariant = new Map(legacy ? meta.models.map(m => [m.slug, m.releaseSlug]) : []);
    const releaseBySlug = new Map();
    for (const release of requireRows(meta.releases)) {
      if (typeof release.slug !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(release.slug)
        || !release.name || !release.creator?.name || releaseBySlug.has(release.slug)) throw new Error('Invalid or duplicate AA release identity');
      releaseBySlug.set(release.slug,release);
    }
    // New public payloads identify configurations by release + full display name,
    // not variant slugs. Keep the derived key explicitly local, never invent URLs.
    const localKeys = new Set();
    if (!legacy) for (const model of initial) {
      const release = releaseBySlug.get(model.release?.slug);
      if (releaseDirectory && (!release || release.name!==model.release?.name || release.creator.name!==model.modelCreatorName ||
          !/^\d{4}-\d{2}-\d{2}$/.test(release.releaseDate))) throw Error('AA directory identity mismatch: '+model.name);
      if (!release || typeof model.name !== 'string' || !model.name.trim()
        || (Array.isArray(release.modelNames) && release.modelNames.length > 0 && !release.modelNames.includes(model.name))) throw new Error('Missing AA release/configuration identity');
      const key = JSON.stringify([release.slug,model.name]);
      if (localKeys.has(key)) throw new Error('Duplicate AA release/configuration identity');
      localKeys.add(key);
    }
    const terminalVersions = [...new Set(initial.flatMap(m=>Object.keys(m.scores??{})).flatMap(key=>{
      const match=key.match(/^terminalbench-(\d+)-(\d+)$/);
      return match?[`${match[1]}.${match[2]}`]:[];
    }))].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
    const frontierCodeVersions = [...new Set(initial.flatMap(m=>Object.keys(m.scores??{})).flatMap(key=>{
      const match=key.match(/^frontiercode-(\d+)-(\d+)$/);
      return match?[`${match[1]}.${match[2]}`]:[];
    }))].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
    const evaluations = ['aa-models', 'aa-omniscience'].includes(adapter) && !legacy ? property(flight, 'evaluations') : null;
    const indexEval = evaluations?.intelligenceIndex
      ?? evaluations?.generalEvaluations?.find(e => !e.deprecated && e.href === '/evaluations/artificial-analysis-intelligence-index')
      ?? evaluations?.headlineIndexes?.find(e => !e.deprecated && e.href === '/evaluations/artificial-analysis-intelligence-index');
    const omniEval = evaluations?.generalEvaluations?.find(e => !e.deprecated && e.href === '/evaluations/omniscience');
    const version = adapter === 'aa-models'
      ? (legacy ? flight.match(/Artificial Analysis Intelligence Index v(\d+(?:\.\d+)+)/)?.[1]
        : indexEval?.name?.match(/^Artificial Analysis Intelligence Index v(\d+(?:\.\d+)+)$/)?.[1])
      : adapter === 'aa-omniscience'
        ? (legacy ? flight.match(/AA-Omniscience v(\d+(?:\.\d+)+)/)?.[1]
          : omniEval?.name?.match(/\bAA-Omniscience v(\d+(?:\.\d+)+)\b/)?.[1])
        : adapter === 'aa-frontiercode'
          ? frontierCodeVersions.at(-1)
          : terminalVersions.at(-1);
    const rows = initial.filter(m => !m.deprecated).flatMap(m => {
      const score = adapter === 'aa-models' ? m.intelligenceIndex
        : adapter === 'aa-omniscience' ? m.omniscience
        : adapter === 'aa-frontiercode' ? m.scores?.[`frontiercode-${version?.replaceAll('.','-')}`]
        : m.scores?.[`terminalbench-${version?.replaceAll('.','-')}`];
      if (score == null) return [];
      if (!Number.isFinite(score)) throw new Error('Invalid AA score');
      const release = releaseBySlug.get(legacy ? releaseByVariant.get(m.slug) : m.release.slug);
      if (!release) throw new Error(`Missing AA release identity: ${m.slug}`);
      return [{ identity: release.name, sourceId: legacy ? m.slug : `local:aa-configuration:${JSON.stringify([release.slug,m.name])}`,
        ...(!legacy ? {sourceIdKind:'local-release-name-key'} : {}), label: m.name, score: score * (adapter === 'aa-terminal' || adapter === 'aa-frontiercode' ? 100 : 1),
        fallbackEnabled: /\bDefault Fallback\b/i.test(m.name),
        maker: release.creator.name, releaseDate: release.releaseDate, releaseSlug: release.slug,
        effort: m.name.match(/\((Persistent|Max|Xhigh|High|Medium|Low|Minimal|Non-reasoning|Reasoning)\b/i)?.[1]?.toLowerCase() ?? null,
        source: legacy ? `https://artificialanalysis.ai/models/${m.slug}` : `https://artificialanalysis.ai/models/releases/${release.slug}` }];
    });
    if (!version) throw new Error('AA version missing');
    const recordNote = adapter === 'aa-models' && version === '5.1.1' ? {
      en: 'AA Intelligence Index 5.1.1 combines nine evaluations. Terminal-Bench 4.1 and Terminal-Bench-Science 0.1 move to mini-swe-agent 3.1.0 with context compaction, and FrontierPhysics grading includes runs reaching the 20-hour time limit during a tool call. Scores cannot be compared directly with 5.1.',
      zh: 'AA 智力指数 5.1.1 综合九项评测。Terminal-Bench 4.1 与 Terminal-Bench-Science 0.1 升级至支持上下文压缩的 mini-swe-agent 3.1.0，FrontierPhysics 评分纳入工具调用期间达到 20 小时上限的运行。分数不能与 5.1 直接比较。',
      ja: 'AA 知能指数 5.1.1 は9項目の総合評価です。Terminal-Bench 4.1 と Terminal-Bench-Science 0.1 はコンテキスト圧縮付きの mini-swe-agent 3.1.0 に更新され、FrontierPhysics の採点にはツール呼び出し中に20時間の上限に達した実行も含まれます。5.1 と直接比較できません。'
    } : adapter === 'aa-models' && version === '5.1' ? {
      en: 'AA Intelligence Index 5.1 combines nine evaluations. FrontierPhysics replaces the CritPt v2 hard subset at 10% weight. AutomationBench-AA moves to 1.5 and GDP.pdf to 1.1. Scores cannot be compared directly with 5.0.2.',
      zh: 'AA 智力指数 5.1 综合九项评测。FrontierPhysics 取代 CritPt v2 高难度子集，权重为 10%。AutomationBench-AA 升至 1.5，GDP.pdf 升至 1.1。分数不能与 5.0.2 直接比较。',
      ja: 'AA 知能指数 5.1 は9項目の総合評価です。CritPt v2 の高難度問題に代わり FrontierPhysics が10%を占めます。AutomationBench-AA は 1.5、GDP.pdf は 1.1 に更新され、5.0.2 と直接比較できません。'
    } : null;
    return { version, rows: requireRows(rows), releases: meta.releases, ...(recordNote && {recordNote}), coverage: 'Current non-deprecated configurations in the public page payload with a non-null score; not all historical releases.' };
  }
  if (adapter === 'aa-agents') {
    const flight = flightText(body), rows = new Map(), rawRows = new Map();
    const version = text.match(/Coding Agent Index v(\d+(?:\.\d+)+)/)?.[1];
    if (!version) throw new Error('Coding Agent Index version missing');
    const recordNote = version === '2.1' ? {
      en:'AA Coding Agent Index 2.1: equal-weight FrontierCode-AA 2.0, Terminal-Bench 4.1 and SWE-Atlas-QnA-AA. Not comparable with 2.0. TB 4.1 includes regraded saved outputs and retained 4.0 results. API task costs use provider token counts and typical measured cache hit rates, not subscription prices.',
      zh:'AA 编程 Agent 指数 2.1：FrontierCode-AA 2.0、Terminal-Bench 4.1、SWE-Atlas-QnA-AA 三项等权，不与 2.0 混比。TB 4.1 包含保存产物重评分及沿用的 4.0 成绩。任务 API 成本按提供商 token 数及典型实测缓存命中率计算，不代表订阅价格。',
      ja:'AA コーディング Agent 指数 2.1：FrontierCode-AA 2.0・Terminal-Bench 4.1・SWE-Atlas-QnA-AA の3指標等加重平均であり、2.0 とは比較できません。TB 4.1 には保存済み出力の再採点と引き継がれた 4.0 結果が含まれます。タスク API コストはプロバイダーのトークン数と一般的な実測キャッシュヒット率に基づくもので、サブスクリプション価格ではありません。'
    } : null;
    for (const m of flight.matchAll(/\{"id":/g)) {
      const r = jsonAt(flight, m.index);
      if (!r.displayLabel || !Object.hasOwn(r,'indexScore')) continue;
      if (!Number.isFinite(r.indexScore) || r.indexScore < 0 || r.indexScore > 1 || !r.id || !r.agentName) throw new Error('Invalid AA agent configuration');
      if (typeof r.model?.effort==='string') {
        const ref=r.model.effort.match(/^\$([a-f\d]+):props:comparisons:(\d+):rows:(\d+):model:effort$/i);
        if (!ref) throw Error('Unrecognized AA agent effort reference');
        const target=flightRecord(flight,ref[1])[3]?.comparisons?.[ref[2]]?.rows?.[ref[3]]?.model?.effort;
        if (!target?.slug || typeof target.slug!=='string') throw Error('Missing AA agent effort');
        r.model.effort=target;
      }
      if (rawRows.has(r.id)) {
        // AA also embeds a compact row without the detail panel's optional fields.
        // Compare every shared field and remember details for later duplicates.
        const previous = rawRows.get(r.id);
        for (const key of ['harnessSlug', 'hasReasoningNote', 'toolCalls']) {
          if (!Object.hasOwn(previous, key) && Object.hasOwn(r, key)) previous[key] = r[key];
          if (!Object.hasOwn(r, key) && Object.hasOwn(previous, key)) r[key] = previous[key];
        }
        if (!isDeepStrictEqual(previous, r)) throw new Error('Conflicting AA agent configuration');
        continue;
      }
      rawRows.set(r.id,r);
      if (version === '2.1') {
        const expected=['frontiercode-v2.0','swe-atlas-qna','terminal-bench-v4'];
        if (r.indexComponentCount !== 3 || r.evalCount !== 3 || !Array.isArray(r.evals) || r.evals.length !== 3
          || JSON.stringify(r.evals.map(e=>e.datasetIndexName).sort()) !== JSON.stringify(expected)
          || r.evals.some(e=>!Number.isFinite(e.weight)||Math.abs(e.weight-1/3)>1e-9)) throw new Error('AA 2.1 component methodology mismatch');
        if (!Number.isInteger(r.safety?.fallbackAttemptCount) || r.safety.fallbackAttemptCount < 0
          || !Number.isInteger(r.safety?.attemptCount) || r.safety.attemptCount < 1 || r.safety.fallbackAttemptCount > r.safety.attemptCount) throw new Error('AA 2.1 fallback evidence missing or invalid');
        const hasLinkedRelease = Boolean(r.model?.release?.name || r.model?.release?.shortName);
        const isUnlinkedRow = r.model === null && typeof r.display?.model === 'string' && r.display.model.trim() !== '';
        if (typeof r.isRouter !== 'boolean' || !Object.hasOwn(r, 'model') || (!r.isRouter && !hasLinkedRelease && !isUnlinkedRow)) throw new Error('AA 2.1 model identity missing');
      }
      rows.set(r.id, { identity: r.model?.release?.name ?? r.model?.release?.shortName ?? r.displayLabel, sourceId: r.id,
        label: r.displayLabel, score: r.indexScore * 100, harness: r.agentName,
        router: !!r.isRouter, ...(!r.isRouter && r.model === null ? { unlinkedModel: true } : {}), effort: r.model?.effort?.slug ?? null,
        fallback: Number.isFinite(r.safety?.fallbackAttemptCount) ? r.safety.fallbackAttemptCount > 0 : null,
        fallbackEnabled: /\bDefault Fallback\b/i.test(r.displayLabel),
        meanCost: r.mean?.costUsd ?? null, medianCost: r.percentiles?.costUsd?.p50 ?? null,
        ...(version === '2.1' ? {recordNote, harnessVersions:r.versions??null, unavailable:r.isUnavailable??null,
          components:r.evals.map(e=>({sourceKey:e.datasetIndexName,weight:e.weight})),
          fallbackAttemptCount:r.safety?.fallbackAttemptCount??null,attemptCount:r.safety?.attemptCount??null} : {}) });
    }
    return { version, rows: requireRows([...rows.values()]), ...(recordNote ? {recordNote} : {}), coverage: 'Public agent-variant payload, including routers. Routers are not treated as standalone base models.' };
  }
  if (adapter === 'terminal') {
    const flight=flightText(body), payload = property(flight, 'state');
    let data = payload.queries?.find(q => q.state?.data?.leaderboard)?.state.data;
    if (!data) {
      const query=payload.queries?.find(q=>q.queryKey?.[0]==='leaderboard' && q.queryKey[1]==='terminal-bench/terminal-bench');
      const id=query?.promise?.match(/^\$@([a-f\d]+)$/i)?.[1];
      if (id) {
        data=flightRecord(flight,id);
        if (data.leaderboard?.package!==query.queryKey[1] || data.leaderboard.name!==query.queryKey[2])
          throw Error('Terminal-Bench query mismatch');
      }
    }
    const version = data?.leaderboard.title.match(/Terminal-Bench (\d+(?:\.\d+)+)/)?.[1];
    if (!version) throw new Error('Terminal-Bench version missing');
    const rows = requireRows(data.rows).map(r => {
      if (!Number.isFinite(r.metrics?.accuracy)) throw new Error('Invalid Terminal-Bench score');
      const name = r.metadata.model_display.label;
      return { identity: /^(Opus|Sonnet|Fable|Haiku) /.test(name) ? `Claude ${name}` : name,
        // GitHub documents Fusion as a model router and orchestrator.
        ...(name==='Copilot Fusion' && r.metadata.agent_display.label==='GitHub Copilot' ? {router:true} : {}),
        sourceId: r.id, label: `${r.metadata.agent_display.label} - ${name} (${r.metadata.reasoning_effort})`,
        score: r.metrics.accuracy, harness: r.metadata.agent_display.label, effort: r.metadata.reasoning_effort,
        scoreLow: Number.isFinite(r.metrics.accuracy_ci95_half_width) ? r.metrics.accuracy - r.metrics.accuracy_ci95_half_width : null,
        scoreHigh: Number.isFinite(r.metrics.accuracy_ci95_half_width) ? r.metrics.accuracy + r.metrics.accuracy_ci95_half_width : null,
        sourceRank: r.rank, modelSource: r.metadata.model_display.url,
        sourceCreatedAt:r.created_at??null,sourceUpdatedAt:r.updated_at??null,modelReleaseDate:r.metadata.date??null,
        nTrials:r.metrics.n_trials??r.n_trials??null,nSuccesses:r.metrics.successes??null,
        ...(version === '4.1' ? {scoreProvenance:'not-disclosed-per-row',recordNote:{
          en:'Official TB 4.1 leaderboard includes regraded TB 4.0 artifacts and retained TB 4.0 scores where regrading is unavailable or unsuitable. Per-row provenance is not disclosed; this is not evidence of a fresh 4.1 run.',
          zh:'官方TB 4.1榜包含4.0产物重评分及无法或不宜重评分时沿用的4.0成绩；逐行来源未披露，不代表该配置重新运行了4.1。',
          ja:'公式 TB 4.1 リーダーボードには TB 4.0 成果物の再採点および再採点が不可・不適切な場合に引き継がれた TB 4.0 スコアが含まれます。行ごとの来歴は非公開であり、4.1 での新規実行を示すものではありません。'}} : {}) };
    });
    return { version, rows, ...(version === '4.1' ? {recordNote:rows[0].recordNote} : {}), sourceUpdatedAt: data.leaderboard.updated_at, coverage: version === '4.1'
      ? 'Official TB 4.1 configurations, including all efforts. Includes regraded 4.0 artifacts and retained 4.0 scores; per-row provenance is not disclosed. 官方TB 4.1全部effort配置，包含4.0产物重评分及沿用4.0成绩，逐行来源未披露。'
      : 'All rows in the official leaderboard payload, including all effort levels.' };
  }
  if (adapter === 'design') {
    const raw = body.match(/<script\b[^>]*id="model-rankings-data"[^>]*>([\s\S]*?)<\/script>/)?.[1];
    if (!raw) throw new Error('OpenDesign quality data missing');
    const rows = requireRows(JSON.parse(raw)).map(r => {
      if (!Number.isFinite(r.score)) throw new Error('Invalid OpenDesign score');
      return { identity: r.name, label: r.name, sourceId: r.name, score: r.score, maker: r.maker };
    });
    return { version: null, rows, coverage: 'Quality score dataset, not the weighted quality/cost/speed recommendation ranking. No semantic version published on the source page.' };
  }
  if (adapter === 'deepswe') {
    const data = JSON.parse(body);
    if (!data.generated_at || !data.n_tasks_in_set) throw new Error('DeepSWE provenance missing');
    const rows = requireRows(data.rows).map(r => {
      if (!Number.isFinite(r.pass_at_1)) throw new Error('Invalid DeepSWE score');
      return { identity: r.model, label: `${r.harness} - ${r.model} (${r.reasoning_effort})`, sourceId: r.config,
        score: r.pass_at_1 * 100, meanCost: r.mean_cost_usd, medianCost: r.median_cost_usd,
        scoreLow: Number.isFinite(r.ci_lo) ? r.ci_lo * 100 : null,
        scoreHigh: Number.isFinite(r.ci_hi) ? r.ci_hi * 100 : null,
        costBasis: r.cost_basis, harness: r.harness, effort: r.reasoning_effort };
    });
    return { version: '1.1', sourceUpdatedAt: data.generated_at, rows,
      coverage: 'Official v1.1 live JSON; excludes upstream additions sourced from vendor self-reports.' };
  }
  if (adapter === 'frontier-cs') {
    const models = requireRows(jsDataLiteral(body, 'MODELS'));
    const eci = jsDataLiteral(body, 'ECI');
    const cost = jsDataLiteral(body, 'COST');
    const updatedMatch = body.match(/(?:^|[;,\s])UPDATED\s*=\s*"([^"]+)"/);
    const updatedTime = updatedMatch ? Date.parse(`${updatedMatch[1]} UTC`) : NaN;
    const sourceUpdatedAt = Number.isFinite(updatedTime) ? new Date(updatedTime).toISOString().slice(0, 10) : null;
    const rows = requireRows(models.map(m => {
      const scoreRow = eci[m.id];
      if (!m?.id || !m.name || !m.h || !Array.isArray(scoreRow) || !Number.isFinite(scoreRow[0]))
        throw new Error(`Invalid FrontierCS 2 row: ${m?.id ?? 'unknown'}`);
      const costRow = cost[m.id];
      return {
        identity: m.name,
        sourceId: m.id,
        label: `${m.h} - ${m.name}`,
        score: scoreRow[0],
        scoreLow: Number.isFinite(scoreRow[1]) ? scoreRow[1] : null,
        scoreHigh: Number.isFinite(scoreRow[2]) ? scoreRow[2] : null,
        meanCost: Array.isArray(costRow) && Number.isFinite(costRow[0]) ? costRow[0] : null,
        harness: m.h,
        maker: m.lab ?? null,
      };
    }));
    return { version: null, sourceUpdatedAt, rows, coverage: 'Official FrontierCS 2 FCI leaderboard rows from fcs2-data.js; model × harness configurations.' };
  }
  if (adapter === 'arena') {
    const flight=flightText(body);
    let costs;
    try { costs=property(flight,'costStats'); } catch { /* Task cost is optional; never a token price. */ }
    if (!costs?.entries) {
      const entries=[];
      for (const m of flight.matchAll(/\{"(?:contenderName|modelKey)":/g)) {
        const row=jsonAt(flight,m.index);
        if(Number.isFinite(row.medianUsd))entries.push(row);
      }
      costs={entries};
    }
    return parseArenaData(property(flight,board==='arena_agent_mode'?'snapshot':'leaderboard'),board,costs);
  }
  throw new Error(`Unknown audit adapter: ${adapter}`);
}

export function compareAudit(source, parsed, models, configurations, aliases = {}) {
  const old = configurations.filter(c => c.board === source.board);
  const oldModels = new Set(old.map(c => c.model));
  const baselineVersionChanged = parsed.version !== null && source.baselineVersion !== parsed.version;
  const sourceId = c => {
    const raw = c.raw_record?.secondary ?? {};
    return raw.slug ?? raw.entryId ?? raw.config ?? raw.officialName ?? raw.frontierModelId ?? null;
  };
  const scoreDifferences = [], costDifferences = [], newConfigurations = [];
  if (!baselineVersionChanged) for (const row of parsed.rows) {
    const matches = old.filter(c => sourceId(c) === row.sourceId);
    if (matches.length !== 1) { newConfigurations.push(row.label); continue; }
    const prior = matches[0];
    if (Math.abs(prior.score - row.score) > 0.0001) scoreDifferences.push({ label: row.label, before: prior.score, after: row.score });
    if (Number.isFinite(row.meanCost) && Number.isFinite(prior.mean_cost_usd_per_task) && Math.abs(row.meanCost - prior.mean_cost_usd_per_task) > 0.0001)
      costDifferences.push({ label: row.label, before: prior.mean_cost_usd_per_task, after: row.meanCost });
  }
  const rows = parsed.rows.map(r => {
    const resolved = Object.hasOwn(source, 'identityBySourceId')
      ? (Object.hasOwn(source.identityBySourceId ?? {}, r.sourceId) ? source.identityBySourceId[r.sourceId] : null)
      : resolveModel(r.identity, models, aliases);
    const model = !r.router && !r.unlinkedModel && models.some(m => m.id === resolved) ? resolved : null;
    return { ...r, model, status: r.router ? 'router-review' : !model ? 'identity-review' : !oldModels.has(model) ? 'missing-from-board' : 'tracked-model' };
  });
  return { board: source.board, source: source.url, status: 'checked', baselineVersion: source.baselineVersion,
    currentVersion: parsed.version, versionChanged: parsed.version !== null && source.baselineVersion !== parsed.version,
    baselineConfigurations: old.length, observedConfigurations: rows.length,
    sourceUpdatedAt: parsed.sourceUpdatedAt ?? null, coverage: parsed.coverage,
    ...(parsed.excludedSourceRows ? {excludedSourceRows:parsed.excludedSourceRows} : {}),
    // A changed methodology invalidates direct score/configuration comparisons.
    configurationReviewRequired: true,
    comparisonSkippedForVersionChange: baselineVersionChanged, scoreDifferences, costDifferences, newConfigurations,
    missingFromBoard: [...new Set(rows.filter(r => r.status === 'missing-from-board').map(r => r.model))],
    unresolvedIdentities: [...new Set(rows.filter(r => r.status === 'identity-review').map(r => r.identity))], rows };
}

// Explicit release-name guards disambiguate source slugs reused for checkpoints.
export function resolveAAReleaseIdentity(row, identities) {
  const names=identities.aaReleaseNames?.[row.releaseSlug];
  return names ? names[row.identity] ?? null : identities.aaReleases[row.releaseSlug] ?? null;
}
