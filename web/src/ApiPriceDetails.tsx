import { apiPriceScope, formatApiAmount, type ApiPriceReference } from "./apiPrices";
import { tr } from "./domain";

/** Used by the explorer and rendered unchanged on static model pages. */
export function ApiPriceDetails({ reference, lang }: { reference: ApiPriceReference | null; lang: string }) {
  if (!reference) return null;
  const asOf = reference.asOf ?? new Date().toISOString().slice(0, 10);
  const t = (en: string, cn: string, ja: string) => tr(lang, en, cn, ja);
  const localizedNote = (notes?: { en: string; zh: string; ja?: string }) =>
    !notes ? null : lang === "zh" ? notes.zh : lang === "ja" ? (notes.ja ?? notes.en) : notes.en;
  return <>
    <p>{reference.source
      ? <><a href={reference.source} target="_blank" rel="noopener noreferrer">{t("Official pricing source ↗", "官方价格来源 ↗", "公式料金ページ ↗")}</a> · {t("Checked", "核实于", "確認日")} <time dateTime={reference.checkedAt!}>{reference.checkedAt}</time></>
      : t("Reference prices from the upstream snapshot; pricing conditions and verification date are not independently recorded here.", "参考价来自上游快照；本站尚未独立记录其适用条件与价格核实日期。", "上流スナップショットの参照価格です。適用条件および確認日は本サイトで独自に記録していません。")}</p>
    <p className="api-price-scroll-hint">{t("Swipe the table to see every price.", "左右滑动表格查看全部价格。", "表を左右にスクロールして全料金を確認できます。")}</p>
    <div className="table-wrap api-price-table"><table>
      <caption>{t("Official API rates per million text tokens", "每百万文本 token 的官方 API 标价", "テキスト 100万トークンあたりの公式 API 単価")}</caption>
      <thead><tr>{[t("Tier / conditions", "档位 / 适用条件", "ティア / 適用条件"), t("Cached input", "缓存读", "キャッシュ読込"), t("Input", "输入", "入力"), t("Cache write", "缓存写", "キャッシュ書込"), t("Output", "输出", "出力")].map((s) => <th scope="col" key={s}>{s}</th>)}</tr></thead>
      <tbody>{reference.variants.map((v) => <tr key={v.id}>
        <th scope="row">{apiPriceScope(v, lang)}{v.validFrom && v.validFrom > asOf && <small className="block">{t("Future rate", "未来费率", "将来レート")} · {v.validFrom}</small>}{v.validUntil && v.validUntil < asOf && <small className="block">{t("Expired rate", "已过期费率", "期限切れレート")} · {v.validUntil}</small>}{v.id === reference.variant.id && reference.variants.length > 1 && <small className="block">{t("Default comparison tier", "对比页默认档位", "比較ページの標準ティア")}</small>}{v.notes && <small className="block">{localizedNote(v.notes)}</small>}</th>
        {[v.rates.cachedInput, v.rates.input, v.rates.cacheWrite, v.rates.output].map((n, i) => <td key={i}>{formatApiAmount(n, v.currency)}</td>)}
      </tr>)}</tbody>
    </table></div>
    {reference.notes && <p>{localizedNote(reference.notes)}</p>}
    {reference.additionalSources?.map((url) => <p key={url}><a href={url} target="_blank" rel="noopener noreferrer">{t("Additional pricing conditions ↗", "补充计费条件 ↗", "追加の課金条件 ↗")}</a></p>)}
    <p className="note">{t("An em dash means that rate is not recorded. Cache-write rates are shown separately; subscription costs retain their recorded quota and workload basis.", "— 表示该项价格尚未收录。缓存写入费单独展示；订阅成本沿用其记录的额度与负载口径。", "— は未記録を示します。キャッシュ書き込み料金は別枠で表示しており、サブスクリプション単価は記録された上限と負荷基準をそのまま保持しています。")}</p>
    {reference.recordUrl && <p><a href={reference.recordUrl}>{t("Download the pricing record (JSON)", "下载价格记录（JSON）", "料金レコードをダウンロード（JSON）")}</a></p>}
  </>;
}
