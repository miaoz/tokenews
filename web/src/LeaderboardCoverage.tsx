import type {SiteData, Lang} from './types';
import {intlLocale, tr} from './domain';
import {modelPagePath} from './pageLinks';
import {useState} from 'react';
import {missingReason, unplottedRows} from './chartCoverage';

export default function LeaderboardCoverage({data, board, lang}: {data:SiteData;board:string;lang:Lang}) {
  const [query,setQuery]=useState('');
  const coverage=data.leaderboardCoverage?.[board];
  if(!coverage)return null;
  const t=(en:string,cn:string,ja:string)=>tr(lang,en,cn,ja);
  const refresh=data.leaderboardRefresh?.[board];
  const allRows=unplottedRows(data,board);
  const tokens=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const rows=allRows.filter(r=>tokens.every(tok=>`${r.label} ${r.model??''}`.toLowerCase().includes(tok)));
  const reviewCount=coverage.excluded.filter(r=>r.reason==='identity-review-required').length;
  return <div className="chart-foot">
    {refresh&&refresh.status!=='updated'&&<p role="status">{t(
      `The latest refresh (${refresh.attemptedAt}) did not succeed; showing data verified on ${refresh.checkedAt}.`,
      `最近一次更新（${refresh.attemptedAt}）未成功；当前显示 ${refresh.checkedAt} 核实的数据。`,
      `最新の更新（${refresh.attemptedAt}）に失敗したため、${refresh.checkedAt} 確認済みのデータを表示しています。`,
    )}{refresh.error&&<span> {t('Reason: ','原因：','理由：')}{refresh.error}</span>}</p>}
    {coverage.recordNote&&<p role="note">{coverage.recordNote[lang]??coverage.recordNote.en}</p>}
    {reviewCount>0&&<p role="status">{t(`${reviewCount} new configurations need identity review; verified configurations have updated.`,`${reviewCount} 个新配置的型号身份待审核，已核实配置已更新。`,`${reviewCount} 件の新規設定がモデル識別の確認待ちです（検証済み設定は更新済み）。`)}</p>}
    <details className="unscored">
      <summary>{t(`Source coverage & missing models: ${coverage.observed} configurations, ${coverage.matchedConfigurations} with price references`,`榜单覆盖与缺失原因：${coverage.observed} 个配置，${coverage.matchedConfigurations} 个可对应价格`,`リーダーボード網羅状況と未プロット理由：全 ${coverage.observed} 設定中 ${coverage.matchedConfigurations} 件に価格対応あり`)}</summary>
      <p>{t('Non-frontier points are still drawn; only frontier names are labeled by default. Reviewed quota estimates are explicitly labeled; missing scores or model identities are never invented. The gaps below cover the whole leaderboard, independent of your filters.','非前沿点仍会绘制，默认仅标注前沿名称。已审核的额度推算会单独标识，缺少成绩或型号身份的模型不会强行补点。以下为整个榜单的证据缺口，不随个人筛选改变。','フロンティア以外の点も描画され、初期状態ではフロンティアのモデル名のみ表示されます。検証済みの上限推計値は明示的にラベル付けされ、スコアやモデル識別が欠けている項目を推測で補うことはありません。以下は現在のフィルターに関係なくリーダーボード全体の未対応内訳を示します。')}</p>
      <p>{t('Prices reference the same model version. Agent harness, reasoning effort and subscription quota are not assumed equivalent. Prices retain their own sampling dates.','仅按相同模型版本关联价格；评测代理、推理强度与订阅额度并未视为一致。价格仍保留各自采样日期。','価格は同一モデルバージョンに対して対応付けています。エージェントハーネス・推論強度・サブスクリプション上限の一致は前提とせず、価格には個別のサンプリング日を保持しています。')}</p>
      <p>{t('Checked (US Pacific date): ','核对日期（美国太平洋时间）：','確認日（米国太平洋時間）：')}{coverage.checkedAt}{coverage.sourceUpdatedAt?` · ${t('Source updated','来源更新','出典更新')}: ${coverage.sourceUpdatedAt.slice(0,10)}`:''}
        {coverage.retrievalMethod==='browser-public-source'?t(' · Public structured data retrieved through a browser.',' · 浏览器读取公开结构化数据。',' · ブラウザ経由で公開構造化データを取得。')
          :coverage.retrievalMethod==='official-hf-dataset'?t(' · Retrieved from the official LMArena Hugging Face dataset.',' · 读取自 LMArena 官方 Hugging Face 数据集。',' · 公式 LMArena Hugging Face データセットより取得。'):''}
      </p>
      {!!coverage.excludedSourceRows?.length&&<p>{t(`${coverage.excludedSourceRows.length} additional unranked AutoEval entries are preserved as source evidence, not mixed into the human-vote leaderboard.`,`另有 ${coverage.excludedSourceRows.length} 个无正式排名的 AutoEval 条目，仅保留原始证据，不混入人工投票榜。`,`正式順位のない AutoEval 項目 ${coverage.excludedSourceRows.length} 件は出典証拠として保持しており、人手投票リーダーボードには混在させません。`)}</p>}
      <label className="coverage-search">{t('Find a missing model','查找未绘制的模型','未プロットのモデルを検索')}<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder={t('e.g. Fable 5.2','例如 Fable 5.2','例：Fable 5.2')} /></label>
      {rows.length>0?<table>
        <thead><tr><th>{t('Configurations not plotted','未绘制的配置','未プロット設定')}</th><th>{t('Score','成绩','スコア')}</th><th>{t('Reason','原因','理由')}</th></tr></thead>
        <tbody>{rows.slice(0,60).map((r,i)=><tr key={`${r.label}:${i}`}>
          <td>{r.model?<a href={modelPagePath(r.model,lang)}>{r.label}</a>:r.label}{r.preliminary?<small>{t(' · Preliminary',' · 初步成绩',' · 暫定')}</small>:null}</td>
          <td>{r.score===null?'—':r.score.toLocaleString(intlLocale(lang),{maximumFractionDigits:2})}</td>
          <td>{missingReason(r.reason,lang)}</td>
        </tr>)}</tbody>
      </table>:<p>{t('No matching missing record. The model may already be plotted; use chart search to locate it.','没有匹配的未绘制记录。模型也可能已绘制，可使用图表搜索定位。','一致する未プロット記録はありません。すでにプロット済みの場合はチャート内検索で確認できます。')}</p>}
      {rows.length>60&&<p>{t(`Showing 60 of ${rows.length}; search by name to narrow the list.`,`显示前 60 条，共 ${rows.length} 条；输入名称可缩小范围。`,`${rows.length} 件中先頭 60 件を表示中。名前を入力して絞り込めます。`)}</p>}
      <p><a href="/data/current-leaderboards.json">{t('Download complete source snapshots','下载完整来源快照','出典スナップショット全件をダウンロード')}</a>{' · '}
        <a href="/data/leaderboard-refresh.json">{t('View refresh status','查看更新状态','更新ステータスを確認')}</a>{' · '}<a href="/data/leaderboard-review.json">{t('All-board review','全榜审核记录','全ボード審査記録')}</a></p>
    </details>
  </div>;
}
