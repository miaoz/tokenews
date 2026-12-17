import { useEffect, useState } from 'react';
import { tr } from './domain';
import type { SiteData, Lang } from './types';

export default function CodingPlanWatch({data,lang,channel}:{data:SiteData;lang:Lang;channel?:string}) {
  const [now,setNow]=useState<number|null>(null);
  useEffect(()=>{setNow(Date.now());},[]);
  const watch=data.codingPlanWatch;if(!watch)return null;
  const t=(en:string,cn:string,ja:string)=>tr(lang,en,cn,ja);
  const sources=watch.sources.filter(s=>!channel||s.channel===channel);
  if(!sources.length)return null;
  const failed=sources.filter(s=>s.status==='failed');
  const pending=watch.pending.filter(e=>!channel||e.channel===channel);
  const staleHours=watch.intervalHours*3;
  const stale=now!==null&&now-Date.parse(watch.checkedAt)>staleHours*3600_000;
  const kinds:Record<string,string>=lang==='zh'
    ? {'terms-changed':'价格／额度表变化','model-or-plan-added':'新增型号／套餐条目','model-or-plan-removed':'型号／套餐条目移除','announcement':'公告／条款变化','promotion-expiring':'优惠即将到期','promotion-expired':'优惠已到期'}
    : lang==='ja'
      ? {'terms-changed':'料金・上限表の変更','model-or-plan-added':'モデル／プラン項目の追加','model-or-plan-removed':'モデル／プラン項目の削除','announcement':'告知・規約の変更','promotion-expiring':'キャンペーン終了間近','promotion-expired':'キャンペーン終了'}
      : {};
  return <div className="chart-foot">
    <details className="unscored">
      <summary>{t(`Announcement & plan watch: ${pending.length} pending, ${failed.length} ${failed.length===1?'source':'sources'} failed`,`公告与套餐定期核查：${pending.length} 项待核实，${failed.length} 个来源读取失败`,`告知・プラン定期監視：未確認 ${pending.length} 件、取得失敗 ${failed.length} 件`)}</summary>
      <p>{t(`Checks every ${watch.intervalHours} hours; last run: `,`每 ${watch.intervalHours} 小时检查一次；最近检查：`,`${watch.intervalHours} 時間ごとに確認；最終実行：`)}{watch.checkedAt.replace('T',' ').replace(/\.\d+Z$/,' UTC')}.</p>
      {stale&&<p role="status">{t(`Watch status is over ${staleHours} hours old; the scheduled job may be delayed or failing.`,`检查状态已超过 ${staleHours} 小时，定时任务可能延迟或失败。`,`監視ステータスが ${staleHours} 時間以上前のものであり、定期ジョブが遅延または失敗している可能性があります。`)}</p>}
      <p>{t('Detects new models, alias upgrades, rates, quotas and promotions. Prices and benchmark mappings retain reviewed values. Pending changes persist until resolved with a reason; first collection only establishes a baseline.','自动发现新型号、别名升级、费率、额度及优惠变化；价格和评测映射仍采用已核实记录。待核查项会持续保留，直到附带理由确认处理；首次采集仅建立对比基线。','新モデル、エイリアス更新、レート、上限、キャンペーンの変更を自動検出します。価格とベンチマーク対応付けは検証済みの値を維持し、未確認の変更は理由付きで解決されるまで保持されます（初回収集時はベースラインの確立のみ）。')}</p>
      {failed.length>0&&<ul>{failed.map(s=><li key={s.id}><a href={s.url}>{s.channel} · {s.id}</a> — {t('failed; last success: ','读取失败；上次成功：','取得失敗；最終成功：')}{s.lastSuccessAt??t('never','尚无','なし')}</li>)}</ul>}
      {pending.length>0&&<table><thead><tr><th>{t('Channel','渠道','チャネル')}</th><th>{t('Change','变化','変更内容')}</th><th>{t('Detected','发现时间','検出日')}</th></tr></thead><tbody>{pending.slice(0,15).map(e=><tr key={e.id}><td>{e.channel}</td><td><a href={e.url}>{kinds[e.kind]??e.kind}</a>{e.after?.label?` · ${e.after.label}`:''}</td><td>{e.detectedAt.slice(0,10)}</td></tr>)}</tbody></table>}
      <p><a href="/data/coding-plan-watch.json">{t('Full change queue and source status','完整变更队列与来源状态','変更キューと取得状況の全件')}</a>{' · '}
        {watch.resolvedCount != null && <><a href="/data/coding-plan-reviews.json" download>{t(
          `Download all ${watch.resolvedCount} reviews (JSON)`,
          `下载全站 ${watch.resolvedCount} 条审核记录（JSON）`,
          `全 ${watch.resolvedCount} 件の確認記録をダウンロード（JSON）`
        )}</a>{' · '}</>}
        <a href="https://github.com/miaoz/tokenews/actions/workflows/watch-coding-plans.yml">{t('Scheduled workflow runs','定期任务运行记录','定期ワークフロー実行履歴')}</a></p>
    </details>
  </div>;
}
