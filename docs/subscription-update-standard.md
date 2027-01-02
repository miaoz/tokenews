# Tokenews 订阅套餐更新标准与运维手册

> **适用范围**：`tokenews` 仓库内全部 AI 编程与大模型订阅套餐（Coding Plans、First-party Subscriptions、Reviewed Quota Estimates）的收录、核验、数学换算、自动化监控、促销与退役处理，以及新渠道接入流程。  
> **文档定位**：唯一权威运维规范（Single Source of Truth）。所有数据变更均以本手册与代码层 Fail-Closed 校验器为准；合入主干后相关摘要交叉引用同步至 [`CLAUDE.md`](../CLAUDE.md)、[`data/coding-plans/README.md`](../data/coding-plans/README.md)、[`data/subscription-estimates/README.md`](../data/subscription-estimates/README.md) 与 [`data/api-prices/README.md`](../data/api-prices/README.md)。  
> **基准核验日期**：`2027-01-02`（整合全市场 2027 订阅生态一手实测与适配器评审结论）。  
> **核心铁律**：宁可标注 `quota-unverified` 或暂不画点，也绝不臆造额度、绝不跨版本静默继承分数、绝不静默覆盖上游原始记录、绝不绕过反爬/验证码墙。

---

## 1. 架构与数据层所有权（Architecture & Layer Ownership）

Tokenews 采用**分层叠加、只读上游、逐层 Fail-Closed 校验**的数据管道架构。每次构建由 `web/scripts/build-data.mjs` 按严格顺序合并各数据层，产出 `web/public/data/site.json`、`explorer.json`、`explorer-notes.json`、`compare.json` 及可供审计下载的原始快照与证据文件。

### 1.1 五大数据层与职责边界

| 数据层 | 仓库路径 | 校验与合并适配器 | 所有权与修改方式 | 允许写入的内容 | 严禁越权的行为 |
| --- | --- | --- | --- | --- | --- |
| **L0：上游只读快照** | `upstream/`、`upstream.lock.json` | `scripts/sync-upstream.mjs`、`scripts/lib/build-site-data.mjs` | **只读镜像**（来自 `Fei2411/real-api-pricing`），仅通过 `npm run sync` 更新 | 上游采纳的实测采样点（`data/adopted.csv`、`derived/points.json`）、负载与汇率口径（`data/conventions.json`）、历史榜单与研究证据 | **严禁手工编辑 `upstream/`**；严禁合并上游代码；严禁篡改 `upstream/config/channel-colors.json` |
| **L1：模型目录与独立榜单** | `data/models.json`、`data/leaderboards/` | `scripts/lib/model-catalog.mjs`、`scripts/lib/current-leaderboards.mjs` | Tokenews 独立维护 | 权威模型 ID、名称、厂商、发布日期、独立榜单快照与 `identities.json` 映射 | 严禁为仅有榜单分的模型合成订阅价格点；缺失价格不等于免费；不同版本/Preview/Fast 变体不得静默合并 ID |
| **L2：独立官方 API 参考价** | `data/api-prices/*.json`、`data/api-price-points.json` | `scripts/lib/api-prices.mjs`、`scripts/lib/api-price-points.mjs` | Tokenews 独立维护 | 官方价表核实的当前按量 API 价格（附 `checkedAt`、币种、地区、服务档、上下文区间）；经审核的 `maintained-api` 按量价格点 | 严禁改写历史订阅点的 `list_price`、真实单价或额度；**严禁用订阅 credits 计扣表冒充原厂直连 API 价**（例：Azure Retail Prices API 核实仅 `mai-code-2-flash` 有原厂直连按量计费，`mai-code-2` 无直连按量 SKU，不可抄 Copilot 价入 `microsoft.json`） |
| **L3：官方公式与信用池编程套餐** | `data/coding-plans/current.json`、`evidence-*.json`、`watch-*.json` | `scripts/lib/coding-plans.mjs`、`scripts/lib/coding-plan-watch.mjs` | Tokenews 独立维护 | 具备**公开可核验官方额度/公式/费率**的订阅套餐（Type A–D）、无法量化时的可用性审核记录 `reviews[]`（Type F）、退役上游点 `retiredUpstream` 与旧代标记 `legacyPlanIds` | 严禁写入未经官方公布的猜测额度；严禁将同套餐下不同模型/时段额度相加；严禁把独立月池再乘以 4 周 |
| **L4：经审核的订阅额度推算** | `data/subscription-estimates/current.json`、`evidence-*.json` | `scripts/lib/subscription-estimates.mjs` | Tokenews 独立维护 | 基于官方消费倍率（Factory Droid）、公开可复核审计样本（Fable 5.2）、保守合池锚点外推（`anchor-pool`）、合并周样本（`weeklySamples`）与年付/跨区锚点生成的估算点（Type E） | 严禁掩盖 `quota_is_estimated` 与置信度标注；严禁缺少 `upstreamPlanIds` 防冲突清单；严禁把节日临时赠额或未量化溢出池并入常规月基线 |

### 1.2 构建合并流水线（`web/scripts/build-data.mjs`）

数据按固定顺序流经适配器，后一层只能基于前一层已校验的结果增量合并或显式归档：

```mermaid
flowchart LR
    U["upstream/ · buildSiteData()"] --> M["data/models.json + leaderboards · mergeCatalog()"]
    M --> A["data/api-prices/ + api-price-points.json · addApiPricePoints()"]
    A --> C["data/coding-plans/current.json · mergeCodingPlans()"]
    C --> E["data/subscription-estimates/current.json · mergeSubscriptionEstimates()"]
    E --> L["data/leaderboards/current.json · mergeCurrentLeaderboards()"]
    L --> R["attachRefreshStatus() + apiPrices / apiPointSchedules / codingPlanWatch"]
    R --> O["web/public/data/ · site.json / explorer.json / superseded-points.json"]
```

> **日期语义分离**：`site.json` 中 `generatedAt` 保留上游快照日期；`siteUpdatedAt` 取 `catalogUpdatedAt`、`leaderboardUpdatedAt`、`apiPrices.updatedAt`、`codingPlanUpdatedAt`、`subscriptionEstimatesUpdatedAt` 与 `codingPlanReviews[].checkedAt` 的最新值。监控执行时间（`codingPlanWatch.checkedAt`）与页面构建时间绝不冒充已采纳记录的数据日期。

### 1.3 决策准则：何时在 Tokenews 直接维护 vs. 等待上游同步

| 场景特征 | 推荐落点 | 理由与衔接动作 |
| --- | --- | --- |
| 官方文档公开了**固定美元信用池 / Base+Flex 配额 / 官方积分公式 / 固定 Token 预算**及逐模型费率（如 OpenCode Go、Command Code、Ollama Cloud、GitHub Copilot、TRAE、GLM Coding Plan V3、Tencent TokenHub、Vercel Token Pass、DevPass、Kilo Pass、NanoGPT Pro、synthetic.new） | **直接维护于 `data/coding-plans/current.json`** | 数学完全确定、无需盲测采样、可接入每日 `watch-coding-plans.yml` 监控与 `promoUntil` 自动到期；若上游已有旧记录，通过 `replaces` 显式接管并归档原记录 |
| 官方公开了**模型消耗倍率**（如 Factory Droid），或存在**可独立复核的公开审计日志**，或需基于已有上游锚点对新模型/年付/国际区做**保守推导**（如 Claude Pro Annual、Google AI Pro Annual、MiniMax Global M Plan、Xiaomi MiMo Annual、StepFun Global） | **直接维护于 `data/subscription-estimates/current.json`** | 迅速补齐高频对比缺口；必须填写 `upstreamPlanIds` 防冲突清单，待上游直采实测落地后触发构建拦截并体面退位 |
| **第一方黑盒/动态限额订阅**（如 Claude Pro/Max/Ultra、ChatGPT Plus/Pro/Go、Google AI Pro/Ultra/Plus、Kimi、MiniMax、StepFun、Devin），或**依赖未合并上游 PR 的私有原始日志**（如上游未合并 PR `#365` 的 Claude Pro Opus 5.6 样本） | **等待上游受控饱和实测并合入（`npm run sync`）**；同时在 `data/coding-plans/current.json` 的 `reviews[]` 中记录可用性与未核实原因 | 上游 PR（如 `#319`/`#320`/`#345`/`#365`）**仅可作为调研线索**。其中官方公式类渠道须在当前日期独立实时复核后再入库；依赖私有日志的实测样本则须等待上游审核合并后自动继承（如 `claude_pro_annual` 锚定 `claude_pro::*` 后可随上游自动同步） |
| 仅提供**按量付费 API**（如 DeepSeek API、Chutes、SiliconFlow） | **不进订阅层**；仅维护于 `data/api-prices/*.json`（符合可比口径时可显式加入 `data/api-price-points.json`） | 保持订阅（`billing: "subscription"`）与按量（`billing: "metered"`）清晰分离 |

### 1.4 Fail-Closed 防冲突与历史保全规则

所有覆写、替代与退役操作均须**显式声明、双向校验、保留审计档案**，任何静默覆盖都会导致构建直接抛出异常：

1. **`replaces`（`data/coding-plans/current.json`）**：
   - 声明本条目替代哪些上游 `points.json` 记录。
   - **Fail-Closed 规则**：若目标 `oldId` 不存在、被重复替代，或上游记录日期 `old.data_date > entry.checkedAt`，`mergeCodingPlans()` 立即报错 `Newer upstream quota needs review: <id>`。未填 `replaces` 而 ID 冲突时立即报错 `Coding plan point would overwrite an unreviewed record`。
   - **预防性对账经验**：当上游开放 PR 即将合入与本站一致的新值（例如上游 PR `#345` 将 Command Code GOAT 提至 `$100`，而本站已采用 `$100`），可预先核验并将对应条目的 `checkedAt` 刷新至最新核验日，避免上游合并当日因 `old.data_date > e.checkedAt` 触发无谓告警。
   - **历史保全与断旧分**：被替代的原始上游点完整归档至 `/data/superseded-points.json`；上游 CSV/JSON 原件保持不变。若稳定点 ID 经官方公告确认底层检查点升级（如 `deepseek-v4.1-flash` → `1214`、`hy4-flash` → `hy4.1-flash`），`coding-plans.mjs` 会自动识别 `changedModels` 并剥离指向旧模型配置的过时 `mappings`。
2. **`retiredUpstream`（`data/coding-plans/current.json`）**：
   - 用于**已下线且无替代品**的上游订阅端点（如已移除的 `kimi-k2.6`、`mimo-v2.5`）。
   - 必填字段：`id`、`model`、`expectedDate`（严格等于当前上游 `row.data_date`）、`checkedAt`（`>= row.data_date`）、`source`（`https://`）。上游若变更了该点型号或日期，立即报错 `Retired endpoint needs review: <id>`。
3. **`legacyPlanIds`（`data/coding-plans/current.json`）**：
   - 为旧代订阅保留历史实测样本同时与现役新版明确区隔（如 Ollama 旧会话/周限额、Cursor 旧 Pro/Pro+/Ultra）。原记录备份至 `superseded-points.json`，活跃点追加 ` (Legacy)` 与 `plan_gen: "legacy"`。
   - **旧代不同计费体制隔离原则**：如 BigModel GLM V2 老客档（`glm_coding_*_cn_old_*`，按 5 小时/周 prompt 次数窗口计费）与 V3 新客档（按周积分计费）底层机制不同，**严禁将 V2 并入 V3 积分公式**，须完整保留这 18 个上游老客点不动，仅在 `reviews[]` 说明新模型在老客档的消耗规则。
4. **`archivedPointIds`（`data/subscription-estimates/current.json`）**：
   - 当某上游点因促销倍率过期（如 Factory `gemini-3.8-flash` 0.3× 结束恢复 0.6×、`gpt-5.6-sol` 1.6× 结束恢复 2×）或首发临时额度失效而需由新估算替代时，先显式归档原上游点。
   - **Fail-Closed 规则**：严格核对 `model`、`data_date <= latestSampleDate`、`expectedMonthlyTokens`、`expectedPriceUsdPerMillion` 及档案 ID 唯一性；上游一旦更新该点即强制人工复核。
5. **`upstreamPlanIds`（`data/subscription-estimates/current.json`）**：
   - 每条估算记录**必填**上游可能使用的所有 `plan_id` 别名数组（如 `["claude_max_5x", "claude_max"]`、`["google_ai_pro_us", "google_ai_pro"]`）。
   - **Fail-Closed 规则**：只要 `activePoints` 中出现同 `model` 且 `plan_id`（或 `id` 前缀）命中 `upstreamPlanIds` 的上游点，`mergeSubscriptionEstimates()` 立即报错 `upstream plan sample requires review: <id>`，督促维护者退役估算并在 `evidence-YYYY-MM-DD.json` 记入 `retiredInFavourOfUpstream`。
6. **`weeklySamples`（`data/subscription-estimates/current.json`）**：
   - 合并同一上游点的多段周百分比样本，原位更新并保留稳定点 ID 与映射，原记录归档入 `superseded-points.json`，严格校验 `expectedDate`、`expectedTokens`、`expectedBlend`（误差 `< 1e-9`）。

---

## 2. 计费模型分类与精确数学规范（Billing Archetypes & Math Rules）

### 2.1 全局统一口径（源自 `upstream/data/conventions.json`）

所有订阅点最终均收敛至统一的可比指标：

$$\text{Real Price (USD/MTok)} = \frac{\text{Monthly Fee (USD)}}{\text{Usable Monthly Tokens}} \times 10^6, \qquad \text{monthly\_yi} = \frac{\text{Usable Monthly Tokens}}{10^8}$$

- **有效折扣率**：$d = \dfrac{\text{Monthly Fee (USD)}}{\text{Effective Monthly API/Credit Worth (USD)}}$（无公允美元 API 标价对照的纯 Token 预算或原始 token 样本记 `d: null`）。
- **周月折算系数**：`conventions.monthWeeks = 4`（仅适用于**按周重置**的额度；**独立月池绝不可再乘以 4**；`30/7` 仅作方法论灵敏度说明）。
- **人民币汇率**：统一读取 `data.conventions.usdPerCny`（当前基准 `6.7787`，CFETS 中间价，严禁在脚本中硬编码其他汇率）。计算规则：`feeUsdExact = monthlyLocalPrice / usdPerCny`；展示用 `price_usd = Number(feeUsdExact.toFixed(2))`，而 `real_usd_per_mtok` 使用高精度 `feeUsdExact` 换算以保持与上游 `adopted.csv` 一致。
- **七种标准负载口径（`workload`）**：

| `workload` 标识 | 缓存读 (`cache`) | 新输入 / 缓存写 (`input` / `cacheWrite`) | 输出 (`output`) | 适用场景 |
| --- | ---: | ---: | ---: | --- |
| `standard` | 97.0% | 2.5%（普通输入 `input`） | 0.5% | 默认比较基准：无独立缓存写加价的信用池、公式套餐、按量 API 与标准订阅 |
| `anthropic` | 97.0% | 2.5%（5 分钟缓存写 `cacheWrite`） | 0.5% | Anthropic 第一方订阅与 Claude 系列按 5 分钟缓存写计费的场景 |
| `cacheWrite` | 97.0% | 2.5%（缓存写 `cacheWrite`，替代普通输入） | 0.5% | 渠道明确收取与普通输入不等的独立缓存写费率（`freshInputBilling: "cache-write"`） |
| `gemini` | 94.0% | 5.5%（普通输入） | 0.5% | 现役 Google AI / Devin 等 Gemini 订阅实测与合池换算（不含 Helium 与旧 3.6 Flash） |
| `geminiHelium` | 90.0% | 9.5%（普通输入） | 0.5% | Gemini 4 Helium 订阅实测与共享池换算（`subscription-estimates.mjs` 的 `anchor-pool` 已原生支持 `workloadMix: "geminiHelium"`） |
| `lowCache` | 85.0% | 14.5%（普通输入） | 0.5% | 实测缓存命中率偏低的旧档（历史 Step 3.5/3.7 Flash、旧 Gemini 3.6 Flash） |
| `measured` | — | — | — | 缺少 token 分项的原始实测样本，或绝对 token 计数表（`list_blended_usd_per_mtok: null`，UI 标注「未折算」） |

- **排他性原则（不可相加）**：同一套餐内不同模型、不同时段（Peak/Off-peak、日间/夜间）、不同上下文档位（`≤200K` / `>200K`、`≤272K` / `>272K`）均视为**对同一份订阅额度的互斥消耗方案**，严禁求和。
- **年付、多席位与团队池**：
  - **年付套餐**：月费取官方月均等效价（年预付费 $\div 12$，如 Ollama Pro Annual `$200/yr → $16.67/mo`、TRAE Pro Annual `$16.67/mo`、Claude Pro Annual `$200/yr → $16.67/mo`、Google AI Pro Annual `$199.99/yr → $16.67/mo`、MiniMax Global 买 10 送 2、Xiaomi MiMo 年付 88 折），额度仍为按月重置池；单价或额度调整时须同步核查月付与年付。
  - **按席位团队/企业版**（OpenCode Go Teams、GitHub Copilot Business/Enterprise、BigModel/Z.ai GLM Team）：单行记录**每席位月费**与**每席位月额度**，并在三语 `note` 注明最低席位数（如 GLM Team ≥2 席）及是否支持组织级池化。
  - **整团共享池**（Ollama Team `$500/月` 共享 `$1,000` 池）：单行记录整团月费与整团共享池，严禁除以人数伪造单人价。

### 2.2 订阅计费形态分类决策树

```mermaid
flowchart TD
    Start["新发现或变更的 AI 订阅 / 套餐"] --> Q0{"纯按量 API、非生成模型或仅限首月/一次性赠额？"}
    Q0 -- "是" --> Excl["显式排除（§2.9）：按量 API 进 data/api-prices/；决策模型进 reviews(not-comparable)"]
    Q0 -- "否" --> Q1{"官方是否公布固定美元信用池 + 逐模型公开 token 费率？"}
    Q1 -- "是" --> Q1b{"含 Base + Flex 动态配额或按档位限制模型准入？"}
    Q1b -- "是" --> TypeB["Type B：官方基础 + 弹性信用池（GitHub Copilot → data/coding-plans/）"]
    Q1b -- "否" --> TypeA["Type A：固定美元信用池 shared/model/proportional/regen（OpenCode/Command Code/Ollama/TRAE/Vercel/DevPass/Kilo/Synthetic）"]
    Q1 -- "否" --> Q2{"官方是否公布积分/点券公式 + 完整三段缓存费率（含 CNY/周窗/忙闲时）？"}
    Q2 -- "是" --> TypeC["Type C：积分与多币种公式套餐（GLM V3 / Tencent TokenHub → pool: credits）"]
    Q2 -- "否" --> Q3{"官方是否公布固定 Token 预算 + 明确缓存/输入/输出计扣规则？"}
    Q3 -- "是" --> TypeD["Type D：固定 Token 预算套餐（NanoGPT Pro → pool: token-budget）"]
    Q3 -- "否" --> Q4{"是否有官方消耗倍率表、可复核审计日志或同厂同池上游实测锚点？"}
    Q4 -- "是" --> TypeE["Type E：倍率派生 / 审计样本推算（Factory Droid / 第一方年付及跨区 → data/subscription-estimates/）"]
    Q4 -- "否" --> TypeF["Type F：不可量化 / 仅作可用性审核（Amp/Warp/Kiro/JetBrains/Augment/Baidu/Volcengine/Mistral/X/SubQ → reviews[]）"]
```

---

### 2.3 Type A：固定美元信用池（`shared` / `model` / `proportional` / 特殊稳态池）

**代表渠道**：OpenCode Go、Command Code、Ollama Cloud、TRAE、Vercel Token Pass、DevPass、Kilo Pass、synthetic.new（以及在人工浏览器核验解除阻塞后的 OpenDesign Go）。

#### 1) 统一加权费率公式（USD / MTok）

$$R_{\text{eff}} = 0.97 \times r_{\text{cache}} + 0.025 \times r_{\text{fresh}} + 0.005 \times r_{\text{output}}$$

- 无独立缓存写费，或 `rates.cacheWrite === rates.input`（互斥同价）时：$r_{\text{fresh}} = r_{\text{input}}$，**不设置** `freshInputBilling`。
- 官方明确公布 `rates.cacheWrite !== rates.input`（如 1.25× 缓存写）时：经人工核验后设置 `freshInputBilling: "cache-write"`，$r_{\text{fresh}} = r_{\text{cacheWrite}}$（**替代**普通输入，绝不相加）。未声明 `freshInputBilling` 却传入不等 `cacheWrite` 会直接触发 `Cache write billing needs review` 失败。
- $R_{\text{eff}}$ 必须严格大于 `0`；免费或未披露费率严禁生成有限点。

#### 2) 六类现实信用池变体的精确处理规则

| 池变体 | 适配器 `pool` | 有效月额度 $C_{\text{eff}}$ 规则 | 2027 典型案例与避坑要点 |
| --- | --- | --- | --- |
| **共享美元池** | `shared` | $C_{\text{eff}} = \min(\text{entry.monthlyCreditsUsd},\; \text{plan.sharedCreditsUsd})$ | **Ollama**（`$60/$300/$1,000`）；**Command Code Go / Max 10× / Max 20×**（注意 Max 高价模型上限低于总池 `$150/$300`）；**TRAE**（Pro `$20` / Pro+ `$60` / Ultra `$200`，含年付及 Non-U.S./U.S. 双区费率表） |
| **带高级模型周限额的共享池** | `shared` | 普通模型用 `plan.sharedCreditsUsd`；标记 `premium=true` 的模型取 $\min(\text{weeklyPremiumCap} \times 4,\; \text{sharedCreditsUsd})$ 作为 `entry.monthlyCreditsUsd` | **DevPass**：2× 基础池（Lite `$29→$58`、Pro `$79→$158`、Max `$179→$358`），高级模型受周比例上限约束（`10%/12%/15%` 每周 $\times 4 \rightarrow$ `$23.20 / $75.84 / $214.80` 4 周上限）；**排除** 2 次 Reset Pass 赠送重置 |
| **连续订阅稳态倍率池** | `shared` | 取官方**长期稳态（Steady-State）**续费倍率，严禁取首月特惠或短期最高峰充当永久基线 | **Kilo Pass**：0% 加价、0% 支付手续费；连续订阅倍率第 1 月 `1.1×`、第 2 月 `1.5×`、**第 8 月起长期稳态 `1.4×`**（Starter `$19→$26.60`、Pro `$49→$68.60`、Expert `$199→$278.60`）；年付 `1.5×` 单独建档或在 `note` 注明 |
| **滚动再生周池** | `shared` | 先按官方精确再生公式算出每周信用额，再乘以 `monthWeeks = 4` | **synthetic.new**：官网代码确认为 `weeklyCreditQuotaCents = Math.round(700 * monthlyPrice / 30)`（每 201.6 分钟恢复 2%），折合 4 周池为月费的 `28/30`（Go `$9→$8.40`、Standard `$30→$28`、Big `$90→$84`、Bigger `$300→$280`） |
| **单模型标额池** | `model` | $C_{\text{eff}} = \text{entry.monthlyCreditsUsd}$（无 `sharedCreditsUsd`） | **OpenCode Go / Go Plus / Go Teams**；以及在 `proportional` 泛化前的 **Vercel Token Pass**（`$5` / Plus `$20`，如 `glm-5.4` 标额 `$75/$150`；注意以文档标价表为准而非接口差异值，且排除 `$10` 首月节日捆绑包） |
| **归一化比例共享池** | `proportional` | $\sum (\text{spend}_i / \text{cap}_i) \le f_w$；导出 `quota_pool_fractions` 与 `single_model_window_usd` | **Command Code GOAT / Pro**（`monthly: 1, fiveHour: 0.2, weekly: 0.5`）；**Vercel Token Pass**（Pass 含 5 小时 `0.2` 上限且无周上限，Plus 无短窗上限——需按 §4.2 泛化适配器白名单与可选窗口字段） |

#### 3) 月可用 Token 与真实单价

$$\text{monthly\_tokens} = \frac{C_{\text{eff}}}{R_{\text{eff}}} \times 10^6, \qquad \text{real\_usd\_per\_mtok} = \frac{\text{monthlyUsd} \times R_{\text{eff}}}{C_{\text{eff}}}$$

---

### 2.4 Type B：官方基础 + 弹性信用额度（Base + Flex / Dynamic Allotments）

**代表渠道**：**GitHub Copilot AI Credits**（`1 AI credit = $0.01`，自然月 1 日 `00:00 UTC` 重置，不结转，不限量的行内补全不计入对话/Agent 信用池）。

| 套餐档位 (`plan_id`) | 月费 | 官方总额度（Base + Flex） | 有效折扣 $d$ | 核验模型数（2027-01-02） | 池化与 Flex 特性 |
| --- | ---: | --- | ---: | ---: | --- |
| `github_copilot_pro` | `$10` | `1,500 cr = $15`（1,000 Base + 500 Flex） | `0.6667` | 15 模型（21 条目） | 个人档含动态 Flex；严格剔除 14 个高档独占模型 |
| `github_copilot_pro_plus` | `$39` | `7,000 cr = $70`（3,900 Base + 3,100 Flex） | `0.5571` | 29 模型（42 条目） | 含 Codex VS Code 独占的 `gpt-5.4-nano` |
| `github_copilot_max` | `$100` | `20,000 cr = $200`（10,000 Base + 10,000 Flex） | `0.5000` | 28 模型（41 条目） | **脚注优先于勾号**：剔除仅限 Pro+ 脚注的 `gpt-5.4-nano` |
| `github_copilot_business` | `$19/席` | `1,900 cr = $19/席`（无 Flex） | `1.0000` | 28 模型（41 条目） | 组织/企业级池化，按席位计费 |
| `github_copilot_enterprise` | `$39/席` | `3,900 cr = $39/席`（无 Flex） | `1.0000` | 28 模型（41 条目） | 企业级池化，按席位计费 |

**Type B 强制规范**：
1. **双源核验门槛**：必须同时有官方配额页（含精确 credit 美元折算）+ 官方逐模型 token 费率表 + 官方档位准入矩阵，才可入库。
2. **Base vs. Flex 透明披露**：在 `plan.note`（`en`/`zh`/`ja` 三语）中逐项写明 Base 保证基数与 Flex 动态浮动的准确比例、重置时间与无结转条款；`evidence-YYYY-MM-DD.json` 中记录仅 Base 情景对照。
3. **逐档位准入矩阵与脚注审查**：严禁将 Pro 不可用模型（如 `gpt-6.3-astra`、`claude-opus-5.6`、`claude-fable-5.2`、`gemini-4-carbon`/`neon` 等 14 个模型）写入 Pro；当表格勾号与脚注冲突时，以更严格的脚注限定为准。
4. **缓存写与长上下文精确拆分**：仅在官方费率表明确给出 `Cache write = 1.25× Input` 的模型上启用 `freshInputBilling: "cache-write"`（GitHub Copilot 核实为 10 个 OpenAI + 8 个 Anthropic 模型）；按官方精确门槛拆分上下文档（`≤100K/>100K`、`≤200K/>200K`、`≤272K/>272K`）。
5. **促销自动回退**：如 `mai-code-2` 与 `mai-code-2-flash` 的 50% 优惠至 `2027-05-16`，必须填写 `promoUntil: "2027-05-16"` 与 2× 常规 `postPromoRates` / `postPromoScope`。

---

### 2.5 Type C：积分单位与多币种（CNY/USD）公式套餐（含周窗口 / 忙闲时）

**代表渠道**：**智谱 BigModel / Z.ai GLM Coding Plan V3**（个人 Lite/Pro/Max + 团队 Standard/Premium，CN & Global）、**腾讯 TokenHub Token Plan**（通用版 Lite/Pro/Max/Ultra & 混元版 Lite/Pro/Max/Ultra）。

#### 为什么不能把积分强行塞进 USD 美元池？
实测证明（以 GLM-5.4 为例）：官方积分倍率（每万 token `4.6` 输入 / `1.1` 缓存读 / `16` 输出）中缓存读与输入之比为 `1 : 4.18`，而官方美元 API 标价（`$1.40 / $0.26 / $4.40`）中该比例为 `1 : 5.38`——**两者并不成线性比例**。若强行把 40,000–560,000 积分塞入 `monthlyCreditsUsd`，不仅无法对齐 `list_price` 和折扣率 $d$，更会在三语说明中伪造出「月信用额度 `$560,000`」的严重错误！因此 Type C 必须遵循以下标准公式与原生 `pool: "credits"` 建模规范（适配器扩展见 §4.2）：

#### 精确公式

1. **月总积分**：
   $$C_{\text{month}} = \begin{cases} C_{\text{week}} \times \text{conventions.monthWeeks } (4) & \text{按周重置积分池（如 GLM V3：10k / 60k / 140k、Team 66k / 155k）} \\ C_{\text{monthly}} & \text{按自然月发放积分池（如 Tencent TokenHub：} 1\text{ CNY} = 20\text{ credits，严禁再乘 4）} \end{cases}$$
2. **每基准单位加权积分消耗**（`creditRateBasisTokens` 常见为 `10,000` 或 `1,000,000`）：
   $$R_{\text{cr}} = 0.97 \times c_{\text{cache}} + 0.025 \times c_{\text{fresh}} + 0.005 \times c_{\text{output}}$$
3. **月可用 Token、精确美元月费与真实单价**：
   $$\text{monthly\_tokens} = \frac{C_{\text{month}}}{R_{\text{cr}}} \times \text{creditRateBasisTokens} \times \text{quotaMultiplier}$$
   $$\text{feeUsdExact} = \begin{cases} \text{monthlyLocalPrice} \div \text{conventions.usdPerCny} & \text{currency = CNY} \\ \text{monthlyUsd} & \text{currency = USD} \end{cases}$$
   $$\text{real\_usd\_per\_mtok} = \frac{\text{feeUsdExact}}{\text{monthly\_tokens}} \times 10^6$$
4. **独立官方 API 标价对照（`listRatesUsd`）**：单独提供该模型的美元 API 标价以计算准确的 `list_price`、`list_blended_usd_per_mtok` 与 $d = \text{real\_usd\_per\_mtok} \div \text{list\_blended\_usd\_per\_mtok}$。

#### 关键核验铁律（Type C 专项）
- **三段缓存完整度硬门槛**：如果某积分套餐公布了积分总额和输入/输出系数，但**遗漏缓存读取计扣规则**（典型反例：**火山方舟 Agent Plan 个人版**仅公布平价输入=输出 AFP 系数、未披露个人版缓存读是否打折），因 97% 缓存读负载下 1× 与 0.1× 缓存价会造成 ~10 倍单价偏差，**必须拦截并降级为 Type F（`quota-unverified`）**，严禁猜测！
- **交叉验算官方参考表**：若官方公布 95%/96%/98% 缓存命中率下的参考 token 表（如 Z.ai GLM 参考表），须在 `evidence-*.json` 代入相同命中率验算，确保无单位数量级或倍率误读（注意：如 Z.ai 印刷表将 GLM-5.4 粗略写成 1.5× GLM-5.3，而按精确 `1.1` 缓存倍率实算为 `1.538×`，Tokenews 始终以官方精确计费倍率公式为准并注明差异）。
- **忙闲时 / 区间拆分**：对 Peak（`quotaMultiplier = 1`）、Midpoint（`1.5`，如与上游口径衔接时使用）与 Off-peak（`2`，对应 0.5× 积分消耗）分别建独立条目，注明精确时段与时区（如 GLM 高峰为工作日 14:00–18:00 UTC+8）。
- **活动限时优惠与退役联动**：如 GLM-5.3 Flash 50% 积分促销至 `2027-01-31`（使用 `promoUntil` + `postPromoCreditRates`）；Tencent TokenHub 活动 1（`hy4` 五折至 `2027-03-31`）、活动 2–5（至 `2027-01-08 12:00 CST`）及 `kimi-k2.7-code` 退役（`2027-01-07`）均须精确写入到期字段并验证跨日 `asOf` 自动切换。

---

### 2.6 Type D：固定 Token 预算套餐（Token-Budget / Fixed-Token Plans）

**代表渠道**：**NanoGPT Pro**（`$12/月`，每周一 `00:00 UTC` 重置 `60M` 输入 token 预算；缓存读按 `1×` 输入计扣，输出 `0×` 免费不占额度；大部分模型为 `1×`，经官网 JS 代码 `getSubscriptionIncludedInputTokenMultiplier` 核实 20 个指定高成本模型为 `2×`）。

#### 精确公式（原生 `pool: "token-budget"`）

设官方预算仅对各 token 类别按权重 $w = (w_{\text{cache}}, w_{\text{input}}, w_{\text{output}})$ 计扣（NanoGPT Pro 为 `w = (1, 1, 0)`），单模型倍率为 $m \in \{1, 2\}$，在标准负载 `(0.97, 0.025, 0.005)` 下：

$$S_{\text{billed}} = 0.97 \cdot w_{\text{cache}} + 0.025 \cdot w_{\text{input}} + 0.005 \cdot w_{\text{output}}$$
$$\text{monthly\_tokens} = \frac{B_{\text{week}} \times \text{monthWeeks } (4)}{m \times S_{\text{billed}}}, \qquad \text{real\_usd\_per\_mtok} = \frac{\text{monthlyUsd}}{\text{monthly\_tokens}} \times 10^6$$

- **NanoGPT Pro 实算验算**：$S_{\text{billed}} = 0.97 \times 1 + 0.025 \times 1 + 0.005 \times 0 = 0.995$。
  - `1×` 模型：$\dfrac{60\text{M} \times 4}{1 \times 0.995} = 241.206\text{M}$（**2.412 亿 token/月**），真实单价 `$12 / 241.206 = $0.04975/MTok`。
  - `2×` 模型：$\dfrac{60\text{M} \times 4}{2 \times 0.995} = 120.603\text{M}$（**1.206 亿 token/月**），真实单价 `$0.09950/MTok`。
- **字段与文案真实性**：`list_blended_usd_per_mtok` 与 `d` 置 `null`（不伪造 `$1/MTok` 标价或 `$240` 信用额）；三语 `note` 明确写出周输入预算、缓存计扣与输出免费规则。若遇到输入输出合计计扣 `w = (1, 1, 1)` 的绝对 token 池，则 $S_{\text{billed}} = 1$ 且标 `workload: "measured"`。

---

### 2.7 Type E：官方倍率派生与经审计样本推算（`data/subscription-estimates/`）

**代表渠道**：Factory Droid（Pro / Plus / Max）、Claude（Fable 5.2 / Opus 5.6 / Sonnet 5.6 / Pro Annual）、Google AI（Hydrogen / Carbon / Pro Annual）、ChatGPT（Business / Plus 过渡估算）、MiniMax Global M Plan、Xiaomi MiMo Annual & Ultraspeed、StepFun Global。

`scripts/lib/subscription-estimates.mjs` 仅接受经代码严格约束的校准器（`calibration.meter`），任何未审核字段或越界参数均会 Fail-Closed：

| 校准器 (`meter`) | 精确计算公式 | 允许置信度 | 强制守卫与 2027 实战经验 |
| --- | --- | --- | --- |
| `factory`（`manifest.factory`） | $\text{tokens} = \text{anchor\_opus55\_tokens} \times \text{planRatio} \times 1.6 \div \text{multiplier}$ | `low` | 锚定上游 `droid_pro`/`droid_max::claude-opus-5.5`（锁死基准 `1.6`；`droid_plus` 锁死 `5×`）。**2027 实测铁律**：① 剔除 `models.md` 中带 `‡` 标记的弃用模型；② 暂缓 `version-unverified`（`mistral-large-4`）、未入 `models.json` 及 Fast/Ultra Fast 变体；③ 开源模型的 **Droid Core 溢出池**未公开量化上限且先扣 Standard Usage，**绝不因溢出池上调标准倍率估算**；④ `†` 促销倍率结束后（如 `gpt-5.6-sol` 1.6×→2×、`gemini-3.8/3.7-flash` 0.3×→0.6×）必须先把过期上游点移入 `archivedPointIds` 再切常规倍率 |
| `fable-weekly` | $\text{worth} = \dfrac{\text{sampleWorthUsd}}{\text{quotaFraction}} \times 4 \times \text{planRatio}$, $\text{MTok} = \dfrac{\text{worth}}{\text{blend}_{\text{anthropic}}}$ | `planRatio=1` 为 `medium`；否则 `low` | Fable 子周表已内含 50% 上限，**严禁二次折半**；固定校验 Anthropic 5m cache-write 负载 |
| `weeklySamples` | $\text{worth} = \dfrac{\sum \text{worthUsd}}{\sum \text{pp} / 100} \times 4$, $\text{MTok} = \dfrac{\text{worth}}{\text{blend}}$ | `medium` / `high` | 合并同一上游点的多段实测周百分比；原位更新保留稳定点 ID，原记录归档入 `superseded-points.json` |
| `anchor-pool` (`worth-ratio`) | $\text{worth} = \text{anchor\_MTok} \times \text{anchorBlend} \times \text{planRatio}$, $\text{MTok} = \dfrac{\text{worth}}{\text{targetBlend}}$ | 仅限 `low` | **强制同 `vendor`**（`anchor.vendor === model.maker`）；`workloadMix` 为 `lowCache`/`gemini`/`geminiHelium` 时强制与锚点 `workload` 一致。跨模型厂商时不可硬套 `anchor-pool`（如 MiniMax Global M Plan 上 `minimax-m4` 不能锚定 `deepseek-v4.1-flash`，须改用 `direct-weekly`） |
| `anchor-pool` (`same-token-carry`) | $\text{tokens} = \text{anchor\_tokens} \times \text{planRatio}$ | 仅限 `low` | 保守沿用同系列锚点 token 量，不臆测降价红利；也适用于**同池年付**（如 Claude Pro Annual / Google AI Pro Annual / Xiaomi MiMo Annual，`planRatio = 1`）、**确定倍率高速档**（如 `mimo-v2.6-pro-ultraspeed` 精确 10× 消耗 → `planRatio = 0.1`）以及**同配额国际版**（如 StepFun Global 与 CN 相同的 1,600M/8,000M/20,000M Credits） |
| `codex-window` / `codex-week` | $\text{worth} = \text{weeklyUsd} \times 4$, $\text{MTok} = \dfrac{\text{worth}}{\text{blend}_{\text{cacheWrite}}}$ | 仅限 `low` | 仅限 `OpenAI` 模型，要求 `freshInputBilling: "cache-write"` 且 `weeklyUsd <= windowUsd / weeklyShare` |
| `direct-weekly` | $\text{worth} = \text{weeklyWorthUsd} \times 4$, $\text{MTok} = \dfrac{\text{worth}}{\text{blend}}$ | `low` / `medium` | 基于已核实周 API 等价价值直接折算（支持 `standard`/`lowCache`/`gemini`）；适用于跨厂商模型共享周池（如 MiniMax Global M Plan 中以实测周池 `$69.138/wk` 乘以国际版真实档位倍率 **`1× / 3× / 7.5× / 11.5×`**——**严禁直接抄用国区 `1×/3×/12×/33×` 倍率**，且排除限客户端的 MiniMax Code 0.5× 闲时优惠） |
| `m4-raw-week` / `kimi-monthly` | 原始周 token $\times 4 \times \text{planRatio}$；或 $10^6 \times \text{planRatio} \div \text{weightedFraction}$ | `low`（Allegretto 本档除外） | 历史专用校准器；`m4-raw-week` 设 `workload: "measured"`、`blend: null` |

---

### 2.8 Type F：不可量化 / 仅作可用性审核的套餐（`reviews[]`）

当某渠道已确认支持模型、但**无法满足 Type A–E 任一严格数学条件**时，严禁画点，必须写入 `data/coding-plans/current.json` 的 `reviews[]`（同步展示于模型页与供应商页的「渠道可用性与待核实项」表格）。

#### 2027 实测核验的五大「不可量化」典型阻断模式

| 阻断模式 | 对应 `status` | 2027 典型实例（经实时核验） | 晋级为 Type A–E 的前置条件 |
| --- | --- | --- | --- |
| **1. 缺逐模型 token 费率表或与非 token 算力混池** | `quota-unverified` | **Amp**（1:1 美元池但仅公布综合线程价格指数 + 捆绑 Orb 分钟）；**Warp**（信用额与云算力/Agent 小时混扣，无逐模型价表）；**Augment**（API 标价 + 40% 服务费 + Cosmos `$0.19/hr`，无逐模型表） | 官方公布完整逐模型每百万 token 费率表且能剥离纯模型消耗 |
| **2. 仅公布相对倍率或请求次数，缺 token 分母** | `quota-unverified` | **Kiro**（仅相对 Auto `1.0x` 倍率，无 credit-to-token 换算）；**火山方舟 Coding Plan**（纯请求次数）；**阿里云百炼 Coding Plan**（Pro 仅请求上限，Lite 已下线）；**SubQ**（未公布月到账美元数）；**Mistral Vibe** / **The X Subscription（Grok Build）** / **Google AI Plus（`$4.99`）** / **ChatGPT Go（`$8`）** / **Devin 预览模式** | 官方公开绝对信用/token 公式，或上游完成受控饱和实测 |
| **3. 缺缓存读取计扣规则（97% 权重黑洞）** | `quota-unverified` | **火山方舟 Agent Plan 个人版**（公布了 AFP 总额与平价输入=输出系数，但**未披露个人版缓存读计扣**，仅企业共享包披露 3 段缓存价）；**百度千帆 Token Plan 个人版**（动态积分仅 1 个示例，狭义 Token 制排除主力模型）；**阿里云百炼新加坡国际 Token Plan**（未公布美元积分换算率） | 官方明确公布个人版缓存读/写/输入/输出全段计费规则 |
| **4. 费率仅限登录后台可见或被反爬挑战墙拦截** | `quota-unverified` | **JetBrains AI**（`1 credit = $1`，但逐模型美元费率仅在登录后 Air Governance 后台可见；且旧 AI Assistant 于 `2027-01-08` 后下线）；**OpenDesign Go**（公开页触发 Cloudflare Managed Challenge `HTTP 403`，逐模型费率仅在登录工作区后台可见） | 官方公开免登录价表，或通过 T3 人工浏览器合法采集完整可验证快照 |
| **5. 其他明确边界态** | `extra-usage` / `temporary-free` / `not-comparable` / `version-unverified` / `available` / `retired` / `deprecated` | **Cursor** 第三方预付余额 & GitHub Enterprise `Copilot access`（`extra-usage`）；OpenCode `hy4-flash-free`（`temporary-free`）；`jev-1.16.0` / `clef-2` / `subq-snap-1.3`（`not-comparable`）；`mistral/mistral-large-4`（`version-unverified`）；Devin `swe-2.1` 常设免费 & Anthropic 节日半量扣减（`available`）；`hy3` & Copilot 年付退役 Claude 4.x（`retired`）；`kimi-k2.7-code` 2027-01-07 退役（`deprecated`） | 视具体状态转正、留档或随退役保留历史说明 |

**必填字段校验**：`channel`、`models[]`（均须已存在于 `data/models.json`）、`status`、`checkedAt`（`YYYY-MM-DD`）、`source`（`https://`）、`note: { en, zh, ja }`（三语简明陈述官方已核实事实 + 未画点原因）。

---

### 2.9 显式排除清单（Explicit Exclusions）

以下情形**一律不得**作为订阅价格点写入 `data/coding-plans/` 或 `data/subscription-estimates/`：

1. **纯按量付费（Pay-As-You-Go Only）平台**：如 DeepSeek API、Chutes、SiliconFlow、常规按量聚合网关；归入 `data/api-prices/*.json`（符合条件时显式入 `data/api-price-points.json`）。
2. **非生成类模型**：决策/分类模型（Jev、Clef、Snap）、Embedding、Reranker、纯图像/音频/视频模型（如 GitHub Copilot 的 `GPT Image 2.5 Flare`）。
3. **首月特惠 / 一次性赠额 / 节日加倍 / 免费重置次数**：
   - 首月特惠价（如 Vercel Token Pass `$10` 首月节日捆绑包、首月 ¥9.9 体验价）不得充当常规月费，必须使用官方常规续费价。
   - 一次性重置、DevPass 2 次 Reset Pass、Console API 另领赠金、节日临时半量扣减（Anthropic 12 月 21 日–1 月 3 日）均不计入月基线。
4. **不可核验的请求次数与二手聚合价格**：
   - 「每 5 小时 N 次请求」严禁私自假设单次 token 数反推；
   - **地域 IP 门控价格未经一手核验不得采信**（例：`kimi.com/membership/pricing` 在中国区 IP 仅展示 CNY，第三方站流传的 Global USD 年付价 `$180/$372/$948/$1,908` 必须经非中国区 IP 一手打开官方页核实后方可正式入库）。
5. **跨版本 / 跨地区 / 跨速度档静默继承**：
   - 严禁将 `gemini-3.1-flash-lite` 静默挂接到 `gemini-3.1-flash-lite-preview`；
   - 严禁把国区套餐倍率（如 MiniMax CN `1×/3×/12×/33×`）照搬到国际版（Global `1×/3×/7.5×/11.5×`）；
   - Fast / Ultra Fast / Contributor / Preview 变体均须独立核验身份与费率。

---

## 3. 标准化更新周期与操作规程（Refresh Cadence & SOP）

### 3.1 三级运维节奏

| 周期级别 | 触发方式与时间 | 负责内容 | 自动化程度与产出 |
| --- | --- | --- | --- |
| **T1：每日自动化巡检与同步** | GitHub Actions 定时任务（共享并发组 `tokenews-data-updates`，`cancel-in-progress: false` 串行防竞态）：<br>• `00:23 UTC` `watch-coding-plans.yml`<br>• `02:17 UTC` `sync-upstream.yml`<br>• `02:47 UTC` `update-leaderboards.yml` | 1. 抓取 `watch-sources.json` 全部官方价表、模型目录、Changelog 与社媒公告<br>2. 同步上游 `real-api-pricing` 快照并比对 `adapterBaseline`<br>3. 刷新独立榜单并触发 `deploy.yml`（每次成功即部署，确保 `promoUntil`/`validUntil` 跨日自动生效） | 全自动；通过 `build + test + check` 后自动提交部署；上游失败或适配器变更自动开/评 `upstream-sync` Issue |
| **T2：每周人工分诊（Weekly Triage）** | 固定每周一次（建议周一，15–30 分钟），或出现 `pending > 0` / `failedSources > 0` / `upstream-sync` Issue / 监控滞后 `> 72h` 时立即触发 | 1. 逐条核查 `watch-report.json` 中全部 `pending` 事件与 `failedSources`<br>2. 复核未来 14 天内到期的 `promoUntil`、`validUntil` 与模型退役日<br>3. 更新 `current.json`、`watch-resolutions.json` 与 `evidence-YYYY-MM-DD.json` | 人工审核 + 本地全量验证后合入 `main` |
| **T3：双周 / 月度深度市场扫描与上游对账** | 每 2–4 周一次（60–120 分钟） | 1. **人工浏览器核查非自动化渠道**：覆盖 Cloudflare 挑战页（OpenDesign Go）、登录后台价表（JetBrains Air、OpenDesign Workspace）、地域门控 SPA（Kimi Global USD 年付、BigModel/Z.ai 个人前端页）<br>2. **上游对账**：退役已被上游直采替代的 `subscription-estimates` 条目；检视上游近期 PR（仅作线索，实时重验）；刷新重叠项 `checkedAt`<br>3. **Type F 复审与新渠道扫描**：检查 `quota-unverified` 渠道是否公开了新公式或缓存规则<br>4. 运行 `npm run prices:report` 核查独立 API 价格缺口与差异 | 产出版本化证据归档、扩展监控源、补齐覆盖率测试 |

---

### 3.2 标准更新命令清单（SOP Checklist）

在仓库根目录（Node 22，见 `.node-version`）按以下顺序执行：

```sh
# 1. 拉取主干并同步上游只读快照
git pull --ff-only
npm run sync

# 2. 运行官方公告与套餐监控（本地首次需安装浏览器壳：npx playwright install chromium --only-shell）
npm run coding-plans:watch -- --allow-partial
# 若验证全部监控源零失败，执行严格模式（任意源失败返回非零退出码）：
# npm run coding-plans:watch

# 3. 检查待处理事件与失败源（关注 pending[] 与 failedSources）
cat data/coding-plans/watch-report.json

# 4. 完成人工核验并更新 JSON / evidence-*.json / watch-resolutions.json 后，重跑监控刷新队列状态
npm run coding-plans:watch -- --allow-partial

# 5. 全量数据校验、构建、测试、静态页检查与榜单健康体检
npm run prices:check
npm run prices:report
npm run build
npm test
npm run check
node scripts/check-leaderboard-health.mjs

# 6. 提交前检查工作区（确认未手工改动 upstream/ 且所有变更均附带证据文件）
git status
```

> **快速迭代单测命令**（修改适配器或 JSON 时先秒级验算）：
> ```sh
> node --test scripts/lib/coding-plans.test.mjs scripts/lib/subscription-estimates.test.mjs scripts/lib/coding-plan-watch.test.mjs
> ```

---

### 3.3 待处理监控事件（Pending Events）与证据归档操作步骤

监控引擎永远不会在无变化或抓取失败时自动清除 `pending` 事件，且解析器升级不得删除历史事件。处理流程如下：

1. **打开官方原始链接**：读取 `watch-report.json` 中每条 `pending` 事件的 `url`、`kind`、`before`、`after`；对于仅保留文本哈希的 `announcement` 事件，直接访问 `url` 核对变更段落（例：2027-01-02 Factory 3 条待处理事件中，1 条 `factory-models` 仅补充 Droid Core 无需自带 API Key 的说明 → `dismissed`；2 条 `factory-plans` 明确 Droid Core 先扣 Standard Usage 再走未量化溢出池 → `accepted` 并维持保守倍率估算）。
2. **五要素交叉核验**：
   - 模型身份与检查点（`data/models.json`、`identitySource`）；
   - 适用套餐档位与准入矩阵（月付/年付、个人/团队、Pro vs Pro+/Max）；
   - 费率、缓存写与上下文/时段分档；
   - 信用池/积分公式/倍率上限；
   - 优惠有效期与模型下线日。
3. **更新业务清单**：同步修改 `data/coding-plans/current.json`（以及按需更新 `data/subscription-estimates/current.json`、`data/models.json`、`data/api-prices/*.json`）。
4. **写入版本化证据文件**：
   - 新增 `data/coding-plans/evidence-YYYY-MM-DD.json`（涉及估算则同步新增 `data/subscription-estimates/evidence-YYYY-MM-DD.json`），记录 `checkedAt`、`reviewedAt`、全部核验 `sources[]`、结构化 `decisions[]`（含旧值→新值、公式验算、拒绝的备选方案与淘汰点 ID）。
   - 将文件名追加到对应 `current.json` 的 `evidenceFiles[]` 数组末尾。
5. **写入显式决议（`data/coding-plans/watch-resolutions.json`）**：
   ```json
   {
     "id": "<watch-report.json 中事件的完整 64 位 sha256 id>",
     "status": "accepted",
     "reviewedAt": "2027-01-02T12:00:00.000Z",
     "reason": "明确陈述官方核验事实及对应处理动作或驳回为文档噪音的理由",
     "category": "pricing"
   }
   ```
   - **Fail-Closed 约束**（`reconcileWatch()`）：`status` 仅限 `"accepted"` / `"dismissed"`；`reason` 非空；`reviewedAt` 必须合法且 **`>= event.detectedAt`**；禁止重复 `id` 或未知 `id`。
   - **必须重跑监控**：编辑 `watch-resolutions.json` 后重跑 `npm run coding-plans:watch -- --allow-partial`，确保 `watch-state.json`、`watch-report.json` 与 `resolvedCount` 严格一致（`build-data.mjs` 会在不一致时报错 `Watch report and reviewed event archive disagree`）。

---

### 3.4 促销到期、条件加额与模型退役检查清单

每次 T2 周检与 T3 月检按以下清单逐项核对（**特别注意月末/月初及季度节点，且谨防官网规则页残留已过期促销标签**，例如 2027-01-02 核实火山方舟规则页仍残留 2026-12-21 已过期的 `minimax-m4` 促销标注）：

- [ ] **`promoUntil`（`data/coding-plans/current.json`）**：
  - 必填配套 `postPromoRates`（或 Type C 的 `postPromoCreditRates`）与三语 `postPromoScope`。
  - 到期前 7 天自动产生 `promotion-expiring` 事件，过期后产生 `promotion-expired` 事件；`asOf > promoUntil` 构建自动切换至常规费率。
  - **2027 近期关键到期追踪示例**：`2027-01-05`（火山方舟 `kimi-k3.2-flash`）、`2027-01-08`（Tencent TokenHub 活动 2–5）、`2027-01-31`（GLM-5.3 Flash 50% 积分优惠）、`2027-03-31`（Tencent TokenHub `hy4` 五折）、`2027-05-16`（GitHub Copilot `mai-code-2` / `mai-code-2-flash` 五折）。
- [ ] **`promoCondition: "capacity-limited"`**：
  - 仅用于官方无固定截止日的容量加额（如 Command Code GLM-5.3 Flash），必须配 `promoSource` 且**严禁填写 `promoUntil`**。每两周主动抽查。
- [ ] **`validFrom` / `validUntil`（`data/api-prices/*.json` & `apiPointSchedules`）**：
  - 预约调价须配置无重叠日期区间，`buildApiPointSchedules()` 会打包时间表防止静态包滞后。
- [ ] **估算层限时倍率与节日活动（`data/subscription-estimates/current.json`）**：
  - 核查 Factory `models.md` 中所有 `†` 促销倍率（如 `gemini-3.8/3.7-flash` 2027-01-01 恢复 0.6×、`gpt-5.6-sol` 2026-11-22 恢复 2×）及上游点是否已过期；过期上游点须移入 `archivedPointIds`。
  - 核查限时节日活动（如 Anthropic 假日半量扣减截至 `2027-01-03 16:00 PT`）结束后更新 `reviews[]`。
- [ ] **模型与产品退役日（Deprecation / Sunset Dates）**：
  - **2027 近期关键退役追踪示例**：`2026-12-30/31`（Tencent `hy3`、OpenCode `-fast` 端点已移除）、`2027-01-07`（Tencent TokenHub `kimi-k2.7-code`）、`2027-01-08`（JetBrains 旧 AI Assistant 下线）、`2027-01-12 20:00 UTC+8`（Kimi `K2.8 Preview` 与 `K2.7 Code Highspeed`）。
  - 确认退役后：① 从 `entries[]` 移除（若原条目通过 `replaces` 替代上游点，则转入 `retiredUpstream[]`）；② 上游尚存的已退役点加入 `retiredUpstream[]`；③ 按需在 `reviews[]` 记一条 `status: "retired"`，保留 `data/models.json` 身份页完整。

---

### 3.5 监控源接入与维护规范（`data/coding-plans/watch-sources.json`）

#### 字段规范（由 `validateSources()` 强制校验）

| 字段 | 必填 | 校验规则与说明 |
| --- | --- | --- |
| `id` | 是 | 全局唯一，`^[a-z0-9-]+$`，建议 `<channel>-<surface>` |
| `channel` | 是 | 与系统内规范渠道名完全一致 |
| `kind` | 是 | `tables`（价表/模型表/限额表）、`document`（Changelog/博客/条款页）、`social`（官方 X 账号） |
| `url` | 是 | 必须为 `https://` 官方页面或公开 JSON API |
| `format` | 否 | 专用 JSON 解析器标识（现支持 `opencode-models`；可扩展为 `kilo-models`、`llmgateway-models`、`nanogpt-subscription-models`、`minimax-combo-api` 等） |
| `required` | 非 `social` 必填 | 不区分大小写的页面特征词；任一缺失或前 500 字符命中反爬词（`just a moment`/`verify you are human`/`access denied`/`cf-chl-`/`captcha`）立即失败并保留上次快照 |
| `minRecords` | 非 `social` 必填 | 最小有效记录数（`tables` 仅计 `table-row` 行数；`document` 计全部有效记录数），建议取实测核心行数的 **60%–75%** |
| `requiredTables` | 否 | 核心表格守卫 `[{ heading, columns[], minRecords }]`，既防残页又容许外围促销小表自然下架 |
| `ignoredColumns` | 否 | 仅作展示用途的噪声列（如 `["Intelligence"]`），变更不触发事件 |
| `account` / `discoveryUrl` | `social` 必填 | `account` 为官方 X 账号；镜像站仅允许发现帖子 ID，正文与作者身份必须经官方 `publish.twitter.com/oembed` 验真 |

#### 采集方式选型与 2027 实测防坑指南

1. **官方结构化 JSON API（`http-json` + 自定义 `format`）**——最优先：零 DOM 脆弱性、可直接捕获 checkpoint ID 与数值变动（如 OpenCode `/inference/go/v1/models`、Kilo `/api/gateway/models`、DevPass `api.llmgateway.io/v1/models`、NanoGPT `/api/subscription/v1/models`、MiniMax Combo API、BigModel/Z.ai Team public pricing JSON）。
2. **直连 HTTP（`http`：SSR HTML 或 `.md`）**——首选网页方式：
   - **重要避坑（HTML vs `.md` 行数对比）**：并非所有 `.md` 路由都比 HTML 更全！例如 `docs.grok.com/build/agents-window/models-and-pricing` 的 HTML 渲染出 **72 行价表**，而 `.md` 版仅含 **7 行**。接入前务必对比两者实际解析行数，择全而取。
   - **URL 迁移检查**：厂商文档路径频繁重构（如腾讯云 `/1729/` → `/1823/`、DevPass `/devpass/model-categories` → `/learn/model-categories`、Kilo `/kilo-pass` → `/pricing/kilo-pass`、Cursor → `docs.grok.com`），出现 404 或持续重定向时及时更新规范 URL。
3. **Playwright Chromium 回退（`browser`）**——仅用于客户端渲染（CSR）表格页：
   - `watch-coding-plans.mjs` 在直连 HTTP 未通过 `observePage()` 时自动降级至 Chromium（已拦截图片/字体/媒体）。
   - 已知需依赖 Chromium 渲染的源：`docs.trae.ai/ide/{new-plans-and-billing,models}?_lang=en`（ByteDoc SPA，24 与 86 行）、`docs.devin.ai/desktop/models`（静态 HTML 仅含空 `<table id="cost-table"><tbody/></table>`）。本地测试纯 HTTP 行为可设 `CODING_PLAN_WATCH_NO_BROWSER=1`。
4. **反爬挑战墙 / 登录后台 / 地域门控降级规范（严禁绕过）**：
   - **Cloudflare Managed Challenge / Turnstile / CAPTCHA**（如 `open-design.ai/pricing/` 与 `/model-credits/` 返回 `HTTP 403` `cType: "managed"`）：**严禁编写绕过脚本或抓第三方缓存**，亦**不要**将注定每日失败的 URL 登记进 `watch-sources.json`；应将其归类为 **T3 人工浏览器合法采集渠道**，并在 `evidence-*.json` 记录人工采集步骤。
   - **登录后才可见的后台费率表**（如 `open-design.ai/cloud/workspace/models`、JetBrains Air Governance 后台）：同理归入 T3 人工核验。
   - **按 IP 切换币种的 SPA**（如 `kimi.com/membership/pricing`）：CI 仅监控 SSR 文档页，跨区美元价在 T3 周期内由对应区域浏览器人工复核。
5. **官方社媒（`social`）**：仅作公告补充，部分帖子校验失败即整体判该源失败并保留上次成功快照，绝不将失败视作「无更新」。

#### 接入前 `observePage` 实测验证命令

任何新写入 `watch-sources.json` 的源，提交前**必须**跑通 live `observePage()` 检查：

```sh
node --input-type=module -e '
import { observePage } from "./scripts/lib/coding-plan-watch.mjs";
const source = {
  id: "example-pricing",
  channel: "Example",
  kind: "tables",
  url: "https://example.com/pricing",
  required: ["Model", "Pricing"],
  minRecords: 10
};
const res = await fetch(source.url, { headers: { "user-agent": "Tokenews source monitor (+https://tokenews.xyz)" } });
if (!res.ok) throw new Error(`HTTP ${res.status}`);
const obs = observePage(source, await res.text(), new Date().toISOString());
const rows = obs.records.filter(r => r.type === "table-row");
console.log({ totalRecords: obs.records.length, tableRows: rows.length, headings: [...new Set(rows.map(r => r.heading))].slice(0, 8) });
'
```

---

### 3.6 新渠道接入端到端检查清单（New Channel Onboarding Checklist）

每接入一个**全新渠道（Provider / Channel）**，必须逐项完成以下 10 步：

- [ ] **1. 确定唯一规范渠道名**：全站三语（`en`/`zh`/`ja`）统一使用单一品牌名（如 `GitHub Copilot`、`TRAE`、`Vercel`、`DevPass`、`Kilo`、`NanoGPT`、`Synthetic`），禁止中英混拼。检查不与 `upstream/config/channel-colors.json` 或 `MAKERS` 撞名。
- [ ] **2. 核对模型目录（`data/models.json`）**：确保新渠道服务的每个模型 ID 已存在于 `data/models.json`。缺失模型须先补录（含 `id`、`name`、`maker`、`source`、`checkedAt` 及已知 `releaseDate`），不同版本/Preview/Highspeed 变体分立 ID（如 `mai-code-2-flash`、`gpt-5.4-nano`、`minimax-m4-highspeed`、`glm-4.7-flash`）。
- [ ] **3. 检查独立 API 参考价（`data/api-prices/*.json`）**：如遇新原厂模型，独立核查原厂官方按量 API 价表（如 Azure Retail Prices API 核实 `mai-code-2-flash` 应入 `microsoft.json`，而无原厂按量 SKU 的 `mai-code-2` 不得抄写 Copilot 订阅价）。
- [ ] **4. 编写套餐与证据数据**：
  - 按 §2 决策树写入 `data/coding-plans/current.json`（或 `data/subscription-estimates/current.json`）。
  - 规范 `plan_id`：`<channel_slug>_<tier>[_<region>][_<cycle>]`（全小写下划线，供 URL 锚点 `#plan-<slug>` 使用）。
  - 所有 `note`、`identityNote`、`scope` 补齐高质量 `en` / `zh` / `ja` 三语文案。
  - 新建 `evidence-YYYY-MM-DD.json` 并登记至 `evidenceFiles[]`。
- [ ] **5. 注册调色板颜色与对比度（`web/src/palette.ts`）**：
  - 在 `channelColors` 为新画点渠道分配专属 Hex 色值（**严禁改写** `upstream/config/channel-colors.json`；凡上游已定义的渠道如 `Tencent #7DD3FC`，必须与上游保持一致，否则 `domain.test.ts` 严格相等断言会报错）。
  - 满足全部视觉与自动化断言：
    - `domain.test.ts` 守卫：`luminance(light.stroke) < luminance(light.fill) || luminance(hex) < 0.05` 且 `luminance(dotColors(hex, true).fill) > 0.02`；
    - 与全站已有及新增渠道保持 **CIEDE2000 ≥ 15** 感知色差，并验证浅/深双主题下 `readableInk(hex)` 可读性。
    - *注*：仅写入 `reviews[]`、尚无活跃数据点的渠道暂不强制占用散点色板，可预留推荐色待升级画点时启用。
- [ ] **6. 添加供应商 Logo（`web/src/ProviderLogo.tsx` & `web/src/assets/provider-logos/`）**：
  - 放入纯矢量 `<slug>.svg`（无内嵌栅格图片或 `<script>`，梯度 ID 唯一）或 128px `<slug>.webp`；官方另有深色底标时配套提供 `<slug>-dark.svg` / `.webp`。
  - 若 `provider.toLowerCase().replace(/[^a-z0-9]+/g, "-")` 与 `<slug>` 不一致，在 `web/src/ProviderLogo.tsx` 的 `slugs` 映射表显式登记。
  - 若为纯黑/近黑单色矢量且无 `-dark.svg`（如 `github-copilot`、`vercel`），将 `<slug>` 加入 `MONO` 集合以在深色模式反色为 `#ECEEF1`。
  - 在 `web/src/assets/provider-logos/README.md` 补记来源与许可。
- [ ] **7. 配置供应商官网与静态页元信息（`web/scripts/build-pages.mjs`）**：
  - 若该渠道非模型厂商（不在 `MAKERS` 中），在 `PROVIDER_URLS` 登记官网 `https://` URL。
  - 核查生成的 `/providers/<slug>/`、`/zh/providers/<slug>/`、`/ja/providers/<slug>/` 通过 `check-pages.mjs` 全部校验：`<title>` 英文 ≤ 70 / 中日文 ≤ 65、`description` 140–160 字符全站唯一、无 `AI AI`、`#tiers` 无重复套餐显示名。
- [ ] **8. 检查三语套餐展示规则（`web/src/domain.ts` & `web/scripts/build-pages.mjs`）**：
  - 在 `displayPlan(plan, lang)` 中核查并补充新后缀词条（如 `Midpoint → 中间值 / 中間値`、`Codex VS Code`、时段/年付/促销后缀），确认同一供应商下任意两个不同 `plan_id` 经 `displayPlan()` 后**绝不重名**。
- [ ] **9. 接入自动化监控源（`data/coding-plans/watch-sources.json`）**：
  - 按 §3.5 规范新增价表/模型表/Changelog 监控源，跑通 `observePage` 与 `npm run coding-plans:watch -- --allow-partial` 建立基线。
- [ ] **10. 补充回归测试并跑通全套验证**：
  - 在 `scripts/lib/coding-plans.test.mjs`（或 `subscription-estimates.test.mjs`）补充单元测试：覆盖精确算术、上限截取、准入边界、多币种/促销自动回退与 Fail-Closed 变异断言。
  - 在 `web/src/chartCoverage.test.tsx`（及必要时的 `web/src/domain.test.ts`）补充端到端覆盖断言。
  - 执行全绿验证：`npm run prices:check && npm run build && npm test && npm run check && node scripts/check-leaderboard-health.mjs`。

---

## 4. 2027 市场订阅生态全景与适配器扩展规范

本节汇集 2027-01-02 全市场一手核验后的渠道归类、调色板规划与代码层最小化扩展规范，供迭代开发与后续审校直接对照。

### 4.1 2027 全市场渠道计费原型对照表

| 计费原型 | 代表渠道 | 核心计费参数（2027-01-02 实时核验） | 数据落点与适配器现状 | 监控策略 |
| --- | --- | --- | --- | --- |
| **Type A（固定美元池）** | **OpenCode Go** | Go `$10` / Plus `$40` / Teams `$20/席`；`pool: "model"`；5h 20% / 7d 50% | `coding-plans/` 原生支持 | `http-json` (`opencode-models`) + `http` |
| **Type A（固定美元池）** | **Command Code** | Go `$1` (`$10`) / GOAT `$10` (`proportional`, `$100` 上限) / Pro `$20` (`proportional`) / Max 10× `$100` (`$150`) / Max 20× `$200` (`$300`) | `coding-plans/` 原生支持 | `http` (6 表格源 + Changelog) |
| **Type A（固定美元池）** | **Ollama Cloud** | Pro `$20` (`$60`) / Pro Annual `$16.67` (`$60`) / Max `$100` (`$300`) / Team `$500` 整团 (`$1,000`)；`pool: "shared"` | `coding-plans/` 原生支持 | `http` (pricing + blog) |
| **Type A（固定美元池）** | **TRAE** | Pro `$20`/`$16.67` ann (`$20`), Pro+ `$60`/`$50` ann (`$60`), Ultra `$200`/`$166.67` ann (`$200`)；Non-U.S. & U.S. 双区表（26 模型 / 45 档） | `coding-plans/` 原生支持 | `browser` (Playwright 渲染 ByteDoc) |
| **Type A（固定美元池）** | **Vercel Token Pass** | Pass `$5`（5h 20%，无周上限） / Plus `$20`（无短窗上限）；单模型比例池（含新上线 `glm-5.4` `$75/$150`） | 现用 `model` 兼容；建议泛化 `proportional` | `http` |
| **Type A（固定美元池）** | **DevPass** | Lite `$29→$58` / Pro `$79→$158` / Max `$179→$358`（2× 池）；`premium=true` 模型周上限 `10%/12%/15%` × 4 | `coding-plans/` 原生支持 | `http` (+ 可选 `llmgateway-models` JSON) |
| **Type A（固定美元池）** | **Kilo Pass** | Starter `$19` / Pro `$49` / Expert `$199`；0% 加价/手续费；稳态 8 月+ `1.4×`（`$26.60/$68.60/$278.60`） | `coding-plans/` 原生支持 | `http` (+ 可选 `kilo-models` JSON) |
| **Type A（滚动再生池）** | **synthetic.new** | Go `$9→$8.40` / Standard `$30→$28` / Big `$90→$84` / Bigger `$300→$280`（`700×price/30` 再生周池 × 4） | `coding-plans/` 原生支持 | `http` |
| **Type A（受限人工）** | **OpenDesign Go** | 现有 11 个上游点留存；公开页 Cloudflare 403 + 逐模型费率在登录后台 | 留存上游 + `reviews(quota-unverified)` | **T3 人工浏览器核验**（不入 watch） |
| **Type B（Base+Flex）** | **GitHub Copilot** | `1 cr = $0.01`；Pro `$10` (`$15`, 15 模型) / Pro+ `$39` (`$70`, 29 模型) / Max `$100` (`$200`, 28 模型) / Bus `$19` / Ent `$39`；18 模型 `cache-write` | `coding-plans/` 原生支持；`coding-plan-watch.mjs` 已支持 SVG `aria-label` | `http` (5 官方 GitHub Docs 源) |
| **Type C（积分/多币种）** | **Zhipu / Z.ai GLM V3** | CN `¥118/¥538/¥1,078`（Team `¥598/¥1,198`）& Global `$18/$80/$168`（Team `$88/$188`）；周积分 `10k/60k/140k`（Team `66k/155k`）× 4；`glm-5.4` `4.6/1.1/16` per 10k；`5.3-flash` 半价至 `2027-01-31`；V2 老客 18 行不动 | `coding-plans.mjs` 已原生支持 `currency: "CNY"` + `pool: "credits"` | `http` (6 文档表源) + Team 公开 JSON |
| **Type C（积分/多币种）** | **Tencent TokenHub** | 通用 `¥39/¥99/¥299/¥599` & 混元 `¥28/¥78/¥238/¥468`；`1 CNY = 20 credits` 月池；`hy3` 退役、`hy4.1-flash` 原地升级、`kimi-k3.2-flash` 新增、活动到期 `2027-01-08` / `2027-03-31` | 支持 USD 预换算及原生 `currency: "CNY"` + `pool: "credits"` | `http` (3 腾讯云文档源 `/1823/`) |
| **Type D（Token 预算）** | **NanoGPT Pro** | `$12/月`；`60M` 输入 token/周（周一 `00:00 UTC`），缓存读 `1×`、输出 `0×`；`1×` 2.412 亿 / `2×`（20 模型）1.206 亿 | `coding-plans.mjs` 已原生支持 `pool: "token-budget"` | `http` (+ 可选 JSON API 源) |
| **Type E（倍率/锚点）** | **Factory Droid** | `models.md` 78 活跃 / 13 弃用；新增 +40 活跃倍率（+103 点）；`gpt-5.6-sol` 恢复 2× 并归档旧上游点；Droid Core 溢出不加量 | `subscription-estimates/` 原生支持 | `http` (`.md` 3 源) |
| **Type E（锚点/周池）** | **第一方年付及跨区** | Claude Pro Annual `$16.67`、Google AI Pro Annual `$16.67`、MiniMax Global M Plan（`1×/3×/7.5×/11.5×`）、Xiaomi MiMo Annual (-12%) & `ultraspeed` (`0.1×`)、StepFun Global（同配额）、Kimi CN Annual | `subscription-estimates.mjs` 已原生支持 `workloadMix: "geminiHelium"` | `http` (14 新文档源) + Kimi 跨区 T3 人工核验 |
| **Type F（仅审核）** | **不可量化订阅集群** | Amp、Warp、Kiro、JetBrains AI、Augment、Baidu Qianfan、Volcengine Ark、Alibaba 国际 Token Plan & Coding Plan、Mistral Vibe、X/Grok Build、SubQ、Google AI Plus、ChatGPT Go、Devin 预览 | `data/coding-plans/current.json` `reviews[]` | `http`（更新 `cursor-pricing` → `docs.grok.com` HTML 72 行） |

---

### 4.2 适配器与监控引擎能力规范（Adapter & Watch Capabilities）

为原生、准确、Fail-Closed 地承接上述 2027 全市场计费形态，代码层确立以下核心能力（含已在 2027-01-02 集成中落地的原生支持与后续可选 P2 演进项，每项均须配套单元测试与变异失败断言）：

| 状态 / 优先级 | 目标文件 | 能力项 | 精确实现与 Fail-Closed 约束 | 受益渠道 |
| --- | --- | --- | --- | --- |
| **已支持（P0）** | `scripts/lib/coding-plan-watch.mjs` | **保留 `<svg aria-label>` 与扩展 `families` 正则** | `text(n)` 不再跳过 `<svg>`，遇到 `<svg>` 时提取 `attr(n, 'aria-label') ?? ''`，确保 GitHub Copilot 套餐准入矩阵（`Included` / `Not included`）完整进入表行对比；`families` 正则精确覆盖 `MAI-Code\|Ergo\|Fugu\|SubQ\|Hy4\|Hunyuan\|LongCat\|Inkling\|Devstral\|Ernie\|Doubao`（避免通用英文词误报）。 | GitHub Copilot 及所有用图标表达支持状态的官方矩阵表 |
| **已支持（P1）** | `scripts/lib/coding-plans.mjs` | **多币种 `CNY` 与 `pool: "credits"`** | • `plan.currency?: "USD" \| "CNY"`（默认 `"USD"`）：为 `"CNY"` 时要求正数 `monthlyLocalPrice`，读取 `data.conventions.usdPerCny` 计算 `feeUsdExact = monthlyLocalPrice / usdPerCny`，输出 `price_usd = Number(feeUsdExact.toFixed(2))`、`original_price = monthlyLocalPrice`、`currency: "CNY"`，并用高精度 `feeUsdExact` 算 `real_usd_per_mtok`。<br>• `pool: "credits"`：互斥校验 `weeklyCredits`（乘 `conventions.monthWeeks`，断言 `=== 4`）或 `monthlyCredits`，支持 `creditRateBasisTokens`（默认 `1e6`，GLM 为 `10000`）、`creditUnit: {en,zh,ja}`、`creditRates`、`postPromoCreditRates`、`quotaMultiplier`（默认 `1`）、可选 `listRatesUsd` 与 `confidence: "medium" \| "high"`。<br>• 自动生成真实反映积分与人民币/美元原价的三语文案，杜绝 `$40,000` 伪美元误导。 | Zhipu / Z.ai GLM Coding Plan V3、Tencent TokenHub（及未来符合三段缓存条件的 CNY 积分套餐） |
| **已支持（P1）** | `scripts/lib/coding-plans.mjs` | **固定 Token 预算 `pool: "token-budget"`** | • 互斥校验 `weeklyInputTokens`（乘 `monthWeeks`）或 `monthlyTokens`、`tokenWeights: { cache, input, output }`（非负且加权份额 `> 0`）、条目级正数 `tokenMultiplier`。<br>• 按 §2.6 公式计算 `monthly_tokens` 与 `real_usd_per_mtok`，输出 `list_blended_usd_per_mtok: null`、`d: null` 及原生 Token 预算三语文案。 | NanoGPT Pro（及未来固定 Token 预算制套餐） |
| **已支持（P1）** | `scripts/lib/subscription-estimates.mjs` | **`anchor-pool` 支持 `workloadMix: "geminiHelium"`** | • `anchor-pool` 允许集合扩展为 `['standard', 'lowCache', 'gemini', 'geminiHelium']`，校验 `data.conventions.geminiHeliumTokenMix` 为 `90% / 9.5% / 0.5%` 且与锚点 `workload === 'geminiHelium'` 严格匹配。 | Google AI Pro Annual × `gemini-helium` |
| **已支持（P1）** | `web/src/domain.ts` & `web/scripts/build-pages.mjs` & `web/src/palette.ts` | **`Midpoint` 三语化、新渠道色板与 `PROVIDER_URLS`** | • `displayPlan()` 与 `planName()` 补充 `Midpoint → 中间值 / 中間値`。<br>• `palette.ts` 已注册 `GitHub Copilot`、`TRAE`、`Vercel`、`DevPass`、`NanoGPT`、`Kilo`、`Synthetic` 7 个新渠道高对比度色值。<br>• `build-pages.mjs` 的 `PROVIDER_URLS` 已补录上述 7 个新渠道的官方主页外链。 | GLM Midpoint 及 7 个新增画点渠道 |
| **后续可选（P2）** | `scripts/lib/coding-plans.mjs`、`scripts/lib/coding-plan-watch.mjs`、`web/src/ProviderLogo.tsx` | **泛化 `proportional`、JSON 监控格式与矢量 Logo 补齐** | • 按需放宽 `pool: "proportional"` 硬编码 plan ID 白名单并支持可选 `fiveHour`/`weekly` 窗口（适应 Vercel Token Pass）。<br>• 按需在 `coding-plan-watch.mjs` 增加 `kilo-models`、`llmgateway-models`、`nanogpt-subscription-models`、`minimax-combo-api` 结构化 JSON `format` 处理器。<br>• 在 `web/src/assets/provider-logos/` 与 `ProviderLogo.tsx` 为新渠道补齐原生矢量标（当前未配图时自动回退至两字母单字徽章）。 | Vercel Token Pass、Kilo/DevPass/NanoGPT/MiniMax 深度监控及供应商视觉完善 |

### 4.3 新接入渠道调色板与 Logo 预留表（均通过 `domain.test.ts` 与色差校验）

| 渠道 (`channel`) | 状态 | 建议 Hex 色值 | 与既有全站最小色差 | `ProviderLogo.tsx` Slug | `MONO` 反色 |
| --- | --- | --- | --- | --- | --- |
| `Tencent` | 上游已有（**锁定**） | `#7DD3FC` | 沿用 `upstream/config/channel-colors.json` | `tencent`（已有） | 否 |
| `GitHub Copilot` | 新增画点 | `#3B82F6`（备选 `#818CF8`） | ΔE76 = 22.7（邻近 Thinking Machines） | `github-copilot` | **是** |
| `TRAE` | 新增画点 | `#00C853`（备选 `#10B981`） | ΔE76 = 19.6（邻近 OpenAI） | `trae` | 否 |
| `Vercel` | 新增画点 | `#52525B` | CIEDE2000 = 17.93（邻近 Zhipu） | `vercel` | **是** |
| `DevPass` | 新增画点 | `#FF3DE8` | CIEDE2000 = 18.00（邻近 MiniMax） | `devpass` | 否 |
| `NanoGPT` | 新增画点 | `#2EE59D` | CIEDE2000 = 15.44（邻近 StepFun） | `nanogpt` | 否 |
| `Kilo` | 新增画点 | `#987E16` | CIEDE2000 = 19.92（邻近 Subquadratic） | `kilo` | 否 |
| `Synthetic` | 新增画点 | `#F9A88B` | CIEDE2000 = 17.34（邻近 Xiaomi） | `synthetic` | 否 |
| `Baidu` / `Volcengine` | 暂仅 `reviews[]` | 预留 `#2B4C7E` / `#701A75` | CIEDE2000 ≥ 15.68 | `baidu` / `volcengine`（转正时添加） | — |

---

### 4.4 常见踩坑与反模式红线（Lessons Learned）

1. **绝不把独立月池再乘以 4 周**：只有官方明确以「周限额」定义的池（GLM V3、NanoGPT Pro、synthetic.new 再生周池、DevPass 高级模型周上限、周度采样外推）才乘以 `monthWeeks = 4`；自然月信用池（OpenCode、Ollama、Copilot、TRAE、Tencent TokenHub）绝不可乘 4。
2. **绝不忽略表格脚注、档位准入与高价模型低上限**：GitHub Copilot Max 虽在 `gpt-5.4-nano` 列打勾但脚注明确限定 Pro+；Copilot Pro 严格排除 14 个高档模型；Command Code Max 的 Premium 模型上限低于共享池；DevPass 高级模型受周比例上限封顶。
3. **绝不猜测缺失的缓存读价格**：在 97% 缓存读基准负载下，缓存读是否享受折扣直接决定 ~10 倍真实成本差距（如火山方舟 Agent Plan 个人版缺缓存读规则即必须保持 `quota-unverified`）。
4. **绝不把缓存写费率与普通输入相加**：启用 `freshInputBilling: "cache-write"` 时，2.5% 新输入全部按 `cacheWrite` 单价替代计费，绝不叠加。
5. **绝不把订阅计扣表抄成官方直连 API 价**：原厂 API 参考价（`data/api-prices/`）必须独立核查原厂 API 价表（如 Azure Retail Prices API）；无原厂按量 SKU 时宁可留空也不借用 Copilot/OpenCode 等渠道计扣价。
6. **绝不把国区倍率或旧代规则照搬至新代/国际区**：MiniMax Global（`1×/3×/7.5×/11.5×`）与 CN（`1×/3×/12×/33×`）倍率完全不同；GLM V2 老客（prompt 窗口）与 V3 新客（周积分）机制完全不同，必须严格分立。
7. **绝不盲信上游 PR 快照或未核验的地域二手价**：上游 PR 仅作线索，合并进 Tokenews 前须在当日实时核验官网价格、促销延期/过期与模型退役变更；受地域 IP 限制的海外价格须经对应地区一手访问核实。
8. **绝不尝试绕过 Cloudflare / CAPTCHA / 登录墙**：遇到反爬挑战或登录后台价表，立即停止自动化抓取，保留上次经核验的数据并转入 T3 人工浏览器合法采集队列。
