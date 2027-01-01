// The methodology: how real prices, workloads, benchmark context and
// evidence work. Rendered by the explorer's method view and, through
// build-pages.mjs, as the static /methodology/ pages, so both say the same.
import { ArrowUpRight } from "@phosphor-icons/react";
import { displayPlan, metricLabel, number, tr } from "./domain";
import { explorerPath } from "./pageLinks";
import { REPO } from "./SiteChrome";
import type { Lang, SiteData } from "./types";
import CodingPlanWatch from './CodingPlanWatch';

export default function Method({
  data,
  lang,
  zh,
  onBack,
}: {
  data: SiteData;
  lang?: Lang;
  zh?: boolean;
  /** In the explorer: back to the charts. On the static page it is a link instead. */
  onBack?: () => void;
}) {
  const activeLang: Lang = lang ?? (zh ? "zh" : "en");
  const t = (en: string, cn: string, ja: string) => tr(activeLang, en, cn, ja);
  const mix = data.conventions.standardTokenMix;
  return (
    <section className="method-page">
      <p className="kicker">{t("Methodology · how to read the data", "方法论 · 如何理解这些数据", "算出方法 · データの読み方")}</p>
      <h1>{t("Every number has a story.", "每个数字，都有依据。", "すべての数値に根拠があります。")}</h1>
      <p className="method-lead">
        {t(
          "We combine subscription cost and quota evidence with independently maintained official API price references. Capability scores come from independent leaderboards, with their original context preserved.",
          "我们结合订阅成本与额度证据、独立维护的官方 API 参考价，帮助理解模型成本。能力分数引用独立榜单，并保留原始评测语境。",
          "サブスクリプション料金・利用上限の検証データと独自に維持管理する公式 API 参考価格を組み合わせ、モデルの実質コストを可視化します。性能スコアは独立したリーダーボードから引用し、元の評価条件を保持しています。",
        )}
      </p>
      <div className="big-formula">
        <span>{t("Real unit price", "真实单价", "実質単価")}</span>
        <strong>
          {t(
            "Monthly fee ÷ usable monthly tokens",
            "订阅月费 ÷ 每月实际可用 token",
            "月額料金 ÷ 月間の実質利用可能トークン数",
          )}
        </strong>
        <small>USD / 1,000,000 tokens</small>
      </div>
      <div className="method-grid">
        <article>
          <h2>
            01 <span>{t("A floor, not a promise", "价格下限", "実質単価の下限値")}</span>
          </h2>
          <p>
            {t(
              "Allowances assume saturated use. Lower usage increases your effective price. All token types count equally: input, output, cache reads, and cache writes in measured totals. We do not adjust for tokenizer differences or utilization.",
              "额度按饱和使用估算；实际使用不足时单价更高。输入、输出、缓存读写一视同仁，实测采用工具上报 total。不进行分词器或利用率二阶修正。",
              "利用上限は枠を使い切った飽和利用を前提としており、利用量が少ないほど実質単価は上がります。入力・出力・キャッシュ読込・キャッシュ書込はすべて等しく合算し、実測値はツール報告の合計トークン数を用います。トークナイザー差や稼働率による二次補正は行いません。",
            )}
          </p>
          <p>
            {t(
              `A month defaults to ${data.conventions.monthWeeks} weeks. Kimi has an independent monthly pool equal to five weekly pools; Droid's month is 2× its weekly allowance. Model allowances within the same plan are alternatives and must not be summed.`,
              `默认月为 ${data.conventions.monthWeeks} 周；Kimi 独立月池等于周池的 5 倍；Droid 月额度为周额度的 2 倍。同套餐不同模型额度为替代关系，不可相加。`,
              `1か月の標準換算は ${data.conventions.monthWeeks} 週間です。Kimi の独立月間プールは週間枠の 5 倍、Droid の月間上限は週間上限の 2 倍としています。同一プラン内の各モデルの上限は排他的であり、合算はできません。`,
            )}
          </p>
        </article>
        <article>
          <h2>
            02 <span>{t("One comparison workload", "统一比较负载", "統一比較ワークロード")}</span>
          </h2>
          <p>
            {t(
              "Dollar/credit pools priced at public rates and metered APIs are converted using the same three-part workload; for Anthropic models the input share is priced at the 5-minute cache-write rate. Measured samples that include a token breakdown are converted to list-worth at public prices and then to the channel's workload (Gemini 94%/5.5%/0.5% for active Gemini subscriptions, 90%/9.5%/0.5% for Gemini Helium, low-cache 85%/14.5%/0.5% for StepFun and legacy Gemini 3.6 Flash, Anthropic for Claude); samples without a breakdown and official token tables keep raw totals and are flagged as not workload-normalized. Vendor dashboard dollars are calibrated from measured usage, not treated as public-price dollars.",
              "按公开标价记账的美元/credits 池与按量 API，使用统一三段负载折算（Anthropic 档的普通输入份额按 5 分钟缓存写价计）。带 token 分项的实测样本先按公开标价折成美元价值，再按渠道负载档换算（现役 Gemini 订阅用 94%/5.5%/0.5% Gemini 负载、Gemini Helium 用 90%/9.5%/0.5% 负载、StepFun 与旧版 Gemini 3.6 Flash 用 85%/14.5%/0.5% 低缓存负载、Claude 用 Anthropic 负载）；缺分项的实测样本与官方绝对 token 表直接采用 raw 合计，网页标注「未折算」。厂商面板额度美元使用实测标定，不当成公开标价美元。",
              "公開定価ベースのドル／クレジット枠および従量課金 API は同一の 3 区分負荷で換算します（Anthropic 系モデルの新規入力分は 5 分キャッシュ書き込み単価で計算）。トークン内訳付きの実測サンプルは公開定価でドル相当額へ変換したのちチャネル別の負荷区分へ換算し（現行 Gemini サブスクリプションは 94%/5.5%/0.5% の Gemini 負荷、Gemini Helium は 90%/9.5%/0.5% 負荷、StepFun と旧 Gemini 3.6 Flash は 85%/14.5%/0.5% の低キャッシュ負荷、Claude は Anthropic 負荷）、内訳のないサンプルと公式絶対トークン表は生合計のまま「負荷換算なし」と明記します。開発元ダッシュボードのドル枠は実測使用量で較正しており、公開定価ドルとは同一視しません。",
            )}
          </p>
          <div className="mix-values">
            <span>
              <b>{number(mix.cache * 100, "en", 3)}%</b>
              {t("Cache reads", "缓存读取", "キャッシュ読込")}
            </span>
            <span>
              <b>{number(mix.input * 100, "en", 3)}%</b>
              {t("Fresh input", "普通输入", "新規入力")}
            </span>
            <span>
              <b>{number(mix.output * 100, "en", 3)}%</b>
              {t("Output", "输出", "出力")}
            </span>
          </div>
          <p>
            {t(
              "This is a comparison convention, not a measured workload. Anthropic uses the 5-minute write rate for its fresh-input share. Independently reviewed API points can specify a cache-write workload and context band: fresh input is then charged once at that tier's write rate, with TTL and context limits shown in the point notes. Historical quota samples retain their original workload.",
              "这是比较基准，不代表实测负载。Anthropic 档把普通输入份额按 5 分钟写入价计。独立核实的 API 点可明确采用缓存写入负载及上下文分档：新增输入只按对应写入费率计费一次，TTL 和上下文条件见价格点说明。历史额度样本保留原有负载。",
              "これは比較用の基準値であり、実測のワークロードそのものではありません。Anthropic では新規入力分に 5 分キャッシュ書き込み単価を適用します。独自検証済みの API 価格点ではキャッシュ書き込み負荷やコンテキスト区分を指定でき、新規入力はそのティアの書き込み単価で 1 回のみ課金されます（TTL・コンテキスト条件は注記参照）。過去の上限サンプルは元の負荷区分を保持します。",
            )}
          </p>
        </article>
        <article>
          <h2>
            03 <span>{t("Keep the benchmark context", "保留评测语境", "評価条件の保持")}</span>
          </h2>
          <p>
            {t(
              "Each leaderboard uses one selected snapshot; different benchmark versions are never mixed. Code Arena refers to WebDev Overall, not general coding ability. The default view is each model's highest-score configuration; every archived configuration and the reasoning-effort filter remain available. Harness, reasoning effort, service mode, and known score intervals are retained.",
              "每张榜单使用一份选定快照，不混合不同版本的分数。Code Arena 指 WebDev Overall，不代表通用编程能力。默认取每个模型的最高分配置；全部存档配置和推理强度筛选仍可切换。保留框架、推理强度、模式与已知分数区间。",
              "各リーダーボードは指定された単一スナップショットを使用し、異なるバージョンのスコアを混在させません。Code Arena は WebDev Overall を指し、一般的なコーディング能力全体ではありません。初期表示では各モデルの最高スコア設定を採用しつつ、アーカイブ済み全設定および推論強度フィルターを切り替えられます。ハーネス・推論強度・サービスモード・既知の信頼区間はすべて保持されます。",
            )}
          </p>
          <p>
            {t(
              "Mappings do not verify a subscription’s harness or quota-measurement effort. Missing scores remain missing. Qualitative confidence is not a numerical error bar, and score intervals do not change frontier membership.",
              "参考映射不验证订阅框架或额度实测强度。缺分不补分。定性置信度不等于数值误差条；分数区间不改变前沿成员。",
              "対応付けはサブスクリプション側のハーネスや上限測定時の推論強度を検証するものではありません。未収録スコアの補完は行いません。定性的な信頼度は数値の誤差範囲ではなく、スコア区間によってフロンティア構成が変わることもありません。",
            )}
          </p>
        </article>
        <article>
          <h2>
            04 <span>{t("Follow the evidence", "追溯证据", "根拠データの追跡")}</span>
          </h2>
          <p>
            {t(
              "High: dashboard back-calculations, controlled saturation measurements, or official absolute-token/credit tables. Medium: usage logs plus quota reports, or official ratios applied to a strong baseline. Low: single reports, third-party summaries, and cross-plan assumptions.",
              "高：面板反推、受控饱和实测、官方绝对 token/积分表。中：用量日志与额度口述、官方倍率与高等级基准。低：单一口述、第三方综述与跨套餐假设。",
              "高：ダッシュボード逆算・統制下の飽和実測・公式の絶対トークン／クレジット表。中：利用ログと自己申告の組み合わせ、または信頼できる基準値への公式倍率適用。低：単一報告・第三者まとめ・プラン横断の仮定。",
            )}
          </p>
          <p>
            {t(
              "Conflicting historical evidence is archived. The adopted decision and its rationale are exposed for every point. Original evidence text is preserved in its source language.",
              "矛盾的历史证据完整存档。每个点展示采用值、取舍理由及来源，原始证据文字保留原语言。",
              "相反する過去の観測記録もアーカイブされ、すべてのデータ点について採用値と判断理由・出典が公開されます。一次証拠テキストは元の言語のまま保存されます。",
            )}
          </p>
        </article>
      </div>
      <section className="method-sources">
        <h2>{t("Estimates and primary-model references", "估算与主模型参考", "推計値と主要モデル参照")}</h2>
        <p>{t(
          "Where direct quota measurements are missing, reviewed conservative estimates can appear in the default chart and its reference frontier. They are visibly labeled with their confidence level. A price × score point is a reference pairing, not a joint measurement of that subscription, workload and benchmark configuration. Direct measurements remain distinct from estimates; missing scores are never invented.",
          "缺少直接额度实测时，经审核的保守估算可进入默认图与参考前沿，并明示估算及置信度。价格 × 分数只是参考关联，不代表该订阅、负载与评测配置的联合实测。直接实测与估算分开标记，缺失的能力分数不推算。",
          "直接の上限実測が不足している場合、検証済みの保守的な推計値が初期チャートおよび参考フロンティアに表示されることがあります（信頼度とともに明示）。価格 × スコアの各点は参考対応であり、そのサブスクリプション・負荷・ベンチマーク設定の共同実測ではありません。直接実測と推計値は明確に区別され、未収録スコアを推測で補うことはありません。",
        )}</p>
        <p>{t(
          "An evaluation labeled Default Fallback may be shown as a primary-model reference when actual fallback use is unknown, with that uncertainty visible beside the point. This is not a verified pure-model result. Runs with confirmed cross-model fallback remain excluded from single-model price mappings.",
          "标注 Default Fallback 的评测，在实际回退使用未知时可作为主模型参考展示，并在数据点旁明确说明不确定性；这不是已核实的纯单模型结果。已确认发生跨型号回退的运行仍不关联单模型价格。",
          "Default Fallback と記載された評価は、実際のフォールバック発動が不明な場合に限り不確実性を明記したうえで主要モデル参照として表示されることがあります。これは検証済みの純粋な単一モデル結果ではありません。モデル間フォールバックが確認された実行は単一モデル価格の対応付けから除外されます。",
        )}</p>
        <p>{t(
          "Quota estimates state their baseline and conversion assumptions, including the standard cache workload and any applicable model-specific cap, such as a 50% weekly cap. A cap is not extra allowance. One-time resets and separate Console API credits are not added to this subscription-capacity estimate. Estimates are revised when stronger measurements become available.",
          "额度估算列明基准与换算假设，包括标准缓存负载及适用的模型专属上限，例如每周 50% 帽；上限不等于额外额度。一次性重置和另行领取的 Console API credits 不加到本订阅额度估算中。取得更强实测证据后会更新估算。",
          "上限推計では標準キャッシュ負荷やモデル固有の上限（週間 50% 上限など）を含む基準と換算前提を明記しています。上限は追加枠ではありません。単発のリセットや別途付与の Console API クレジットは本推計に含めません。より精度の高い実測データが得られ次第、推計は見直されます。",
        )}</p>
      </section>
      <SubscriptionCoverage data={data} lang={activeLang} />
      <section className="method-sources">
        <h2>{t("Reviewed coding plans", "独立核实的编程套餐", "検証済みコーディングプラン")}</h2>
        <CodingPlanWatch data={data} lang={activeLang} />
        <p>{t(
          "Current third-party model access, token rates and monthly credits are reviewed separately from API references. Monthly tokens equal the effective credit limit divided by the channel's workload-weighted rate. Shared and model limits use the smaller cap; monthly pools are not multiplied by four weeks. Time bands, per-seat Teams fees and whole-team pools are stated separately. Different model and time-band allowances cannot be added together. Legacy samples retain their dates; superseded records remain downloadable.",
          "第三方套餐的当前模型、费率与月信用额度独立核实。月 token = 有效信用额度 ÷ 渠道负载加权费率；共享池与模型上限取较小值，独立月池不乘四周。时段、按成员计费的 Teams 与整个团队共享的额度分别注明。同套餐不同模型与时段的额度不能相加。旧套餐样本保留日期，被替代的记录可下载追溯。",
          "サードパーティ製プランにおける提供モデル・レート・月間クレジット枠は API 定価とは別に検証しています。月間トークン数 = 有効クレジット枠 ÷ チャネルの負荷加重レート。共有枠とモデル別上限がある場合は小さい方を採用し、月間プールに 4 週を掛けません。時間帯区分・シート課金制 Teams・チーム全体共有プールは区別して記載します。同一プラン内の異なるモデルや時間帯の枠は合算できません。旧プランの記録も日付を保持し、置き換えられた記録はダウンロード可能です。",
        )}</p>
        <p>{t(
          "Rollout announcements and release notes are checked alongside plan tables: an unchanged alias may serve a newer checkpoint. Premium caps and long-context rates remain separate. Where a cache-write scenario is stated, fresh input uses the write rate instead of adding ordinary input again. Dated discounts switch to reviewed regular rates on builds after expiry. Temporary free access and unknown credit conversions remain availability records rather than guaranteed token allowances.",
          "上线公告、更新日志与套餐表交叉核对：相同别名可能已升级检查点。高价模型上限与长上下文费率分别处理。注明缓存写入场景的记录，使用写入费率替代普通输入费率，不重复相加。有明确期限的折扣在到期后构建时恢复已核实原价。限时免费或未知 Credits 换算仅记为可用性，不推定保证 token 额度。",
          "ロールアウト告知やリリースノートも料金表と照合しています。同じエイリアスでも新しいチェックポイントへ切り替わっている場合があるためです。上位モデル上限や長コンテキスト料金は分離して扱います。キャッシュ書き込み前提の記録では通常入力料金ではなく書き込み単価を適用し、重複加算しません。期限付き割引は終了日以降のビルドで検証済みの通常価格へ自動的に切り替わります。期間限定無料や換算不明のクレジットは提供状況の記録にとどめ、保証トークン枠とはみなしません。",
        )}</p>
        <p><a href="/data/coding-plans.json">{t("Reviewed plan records (JSON)", "套餐核实记录（JSON）", "検証済みプラン記録（JSON）")}</a>{" · "}<a href="/data/superseded-points.json">{t("Superseded source records (JSON)", "被替代的原始记录（JSON）", "置換済みの元記録（JSON）")}</a></p>
        <p><a href="/data/evidence/coding-plans-evidence-2026-11-04-02.json">{t("Official announcement audit · 2026-11-04", "官方公告交叉核查报告 · 2026-11-04", "公式発表クロスチェック報告 · 2026-11-04")}</a></p>
      </section>
      <section className="method-sources">
        <h2>{t("Official API price references", "官方 API 价格参考", "公式 API 参考価格")}</h2>
        <p>{t(
          "Current API references are checked independently against official sources and include the verification date, currency, processing tier, region and input-length conditions. Model pages show every recorded tier; comparisons use the explicitly selected default tier. Cache-write charges are listed separately. These references do not recalculate the historical allowances or real costs of subscription plans.",
          "当前 API 参考价独立核对官方来源，记录核实日期、币种、服务档、地区及输入长度条件。模型页展示全部已收录档位，对比页采用明确指定的默认档位。缓存写入费单独展示。这些参考价不用于重算订阅套餐的历史额度或真实成本。",
          "最新の API 参考価格は公式出典と照合し、確認日・通貨・サービスティア・リージョン・入力長条件を記録しています。モデルページでは収録済み全ティアを表示し、比較ページでは明示的に指定された標準ティアを使用します。キャッシュ書き込み料金は別枠で示し、これらの参考価格によって過去のサブスクリプション枠や実質単価を再計算することはありません。",
        )}</p>
        <p>{t(
          "Models not yet independently covered retain the API references available in the upstream snapshot, with missing conditions left unknown. An em dash indicates an unrecorded rate, not free usage. The standard-mix reference weights cached reads, fresh input and output; it does not include a separate cache-write charge.",
          "尚未独立收录的模型沿用上游快照已有的 API 参考价，缺失的适用条件保留未知。— 表示该项价格未收录，不代表免费。标准负载参考价按缓存读、普通输入和输出加权，不另计缓存写入费。",
          "独自検証が未対応のモデルは上流スナップショットの API 参考価格を保持し、未記載の条件は不明として扱います。ダッシュ（—）は未記録を意味し、無料を示すものではありません。標準負荷の参考価格はキャッシュ読込・新規入力・出力の加重平均であり、別途キャッシュ書き込み料金は含みません。",
        )}</p>
        <p><a href="/data/api-prices.json">{t("Download current API references (JSON)", "下载当前 API 参考价（JSON）", "最新 API 参考価格をダウンロード（JSON）")}</a></p>
      </section>
      <section className="method-sources">
        <h2>{t("Independent leaderboards", "独立榜单来源", "独立リーダーボード出典")}</h2>
        <p>{t(
          "Vals AI runs Vibe Code Bench with OpenHands and ProgramBench with mini-SWE-agent. We use the mean hidden-test pass rate for ProgramBench. The task table also shows how many programs pass at least 95% or all tests. Task cost, time and tokens are benchmark averages.",
          "Vals AI 使用 OpenHands 评测 Web 应用开发，使用 mini-SWE-agent 评测程序重建。ProgramBench 图表采用隐藏测试平均通过率。任务明细另列通过至少 95% 测试和通过全部测试的程序占比。成本、耗时和 token 均按评测任务取平均。",
          "Vals AI は Web アプリ開発に OpenHands、プログラム再構築に mini-SWE-agent を使用します。ProgramBench のグラフは非公開テストの平均通過率を示し、詳細には95%以上合格と完全解決の割合も掲載。費用、時間、トークンは評価タスク当たりの平均です。"
        )} <a href={explorerPath(activeLang,"board=vals_vibe_code_v1_1_1")}>Vibe Code Bench</a>{" · "}
          <a href={explorerPath(activeLang,"board=vals_programbench_v1")}>ProgramBench</a>{" · "}
          <a href="https://creativecommons.org/licenses/by/4.0/">Vals AI · CC BY 4.0</a></p>
        {Object.entries(data.boards).filter(([id])=>!data.currentBoards || data.currentBoards.includes(id)).map(([id, b]) => (
          <a key={id} href={b.url} target="_blank" rel="noreferrer">
            <span>
              {b.name}
              <small>
                {metricLabel(b.metric, activeLang)} · {t("Snapshot", "快照", "スナップショット")} {b.snapshot}
              </small>
            </span>
            <ArrowUpRight size={18} />
          </a>
        ))}
        <p id="deepswe-archive"><a href="/data/deepswe-v1-1-2026-09-22.json" download>
          {t("DeepSWE v1.1 archive · 70 configurations", "DeepSWE v1.1 历史快照 · 70 个配置", "DeepSWE v1.1 アーカイブ · 70 設定")} · 2026-09-22 (JSON)
        </a></p>
        <p>
          {t("Currency conversion: ", "货币换算：", "通貨換算：")}1 USD ={" "}
          {data.conventions.usdPerCny} CNY ·{" "}
          {data.conventions.exchangeRate.date} ·{" "}
          <a
            href={data.conventions.exchangeRate.source}
            target="_blank"
            rel="noreferrer"
          >
            {activeLang === "zh"
              ? data.conventions.exchangeRate.labelZh
              : data.conventions.exchangeRate.labelEn}
          </a>
        </p>
        <p>
          <a
            href={`${REPO}/blob/main/SOURCES.md`}
            target="_blank"
            rel="noreferrer"
          >
            {t("Full attribution & licensing", "完整署名与许可", "出典とライセンス詳細")}
          </a>{" "}
          ·{" "}
          <a href="/data/adopted.csv" download>
            {t("Download adopted data", "下载采用数据", "採用データをダウンロード")}
          </a>{" "}
          ·{" "}
          <a href="/data/benchmark-configurations.json" download>
            {t("All configurations", "全部评测配置", "全評価設定")}
          </a>
        </p>
      </section>
      {onBack ? (
        <button className="primary" onClick={onBack}>
          {t("Explore the data", "探索数据", "データを探索する")}
          <span className="arrow" aria-hidden="true">→</span>
        </button>
      ) : (
        <a className="primary" href={explorerPath(activeLang)}>
          {t("Explore the data", "探索数据", "データを探索する")}
          <span className="arrow" aria-hidden="true">→</span>
        </a>
      )}
    </section>
  );
}

function SubscriptionCoverage({data,lang}: {data:SiteData;lang:Lang}) {
  const t = (en:string,zh:string,ja:string) => tr(lang,en,zh,ja);
  const rows = data.points.filter(p=>p.billing==="subscription");
  type Rows = typeof rows;
  const groups = (points:Rows,key:(p:Rows[number])=>string) => {
    const result = new Map<string,Rows>();
    for (const p of points) {
      const name = key(p);
      if (!result.has(name)) result.set(name,[]);
      result.get(name)!.push(p);
    }
    return [...result].sort(([a],[b])=>a.localeCompare(b,"en",{numeric:true}));
  };
  const kinds = ["sample","official","derived"];
  const labels = [t("Sample","样本","実測"),t("Official","官方","公式"),t("Estimated","推算","推計")];
  const counts = (points:Rows) => kinds.map((kind,i)=>
    <span key={kind} aria-label={labels[i]}>{points.filter(p=>p.data_date_kind===kind).length}</span>);
  return <section className="method-sources" id="subscription-coverage">
    <h2>{t("Subscription sample coverage","各套餐用量样本覆盖情况","プラン別の利用量サンプル")}</h2>
    <p>{t(
      "Each row counts plan and model combinations, including rate variants. Expand a provider to see which models have usage samples, official rules or estimates. Models on a shared plan draw from the same pool.",
      "按套餐、模型和计费档位组合计数，不代表独立用户数。展开渠道可查看哪些模型有用量样本、哪些按官方规则换算、哪些依赖推算。共享额度的模型不可相加。",
      "プラン、モデル、料金区分の組み合わせ数です。各社を開くと実測、公式条件、推計の内訳を確認できます。共有枠の合算はできません。"
    )}</p>
    <div className="quota-coverage">
      <div><strong>{t("Provider","渠道","提供元")}</strong>{labels.map(label=><span key={label}>{label}</span>)}</div>
      {groups(rows,p=>p.channel).map(([channel,points])=>
        <details key={channel}>
          <summary><strong>{channel}</strong>{counts(points)}</summary>
          {groups(points,p=>displayPlan(lang==="zh"?p.plan:p.plan_en||p.plan,lang)).map(([name,ps])=>
            <section key={name}><strong>{name}</strong>
              {kinds.map((kind,i)=>{
                const models=ps.filter(p=>p.data_date_kind===kind).map(p=>p.model_display);
                return models.length>0 && <p key={kind}><b>{labels[i]}</b> {models.join(" · ")}</p>;
              })}
            </section>)}
        </details>)}
      <div><strong>{t("Total","合计","合計")} · {rows.length}</strong>{counts(rows)}</div>
    </div>
    <p><a href="/data/subscription-coverage.json">{t("Plan breakdown (JSON)","套餐明细（JSON）","プラン内訳（JSON）")}</a>{" · "}
      <a href="/data/subscription-estimates.json">{t("Reviewed quota estimates (JSON)", "已审核额度估算（JSON）", "検証済み上限推計データ（JSON）")}</a></p>
  </section>;
}
