import type { Lang, Point } from "./types";
import ProviderLogo from "./ProviderLogo";
import { GlassSelect, type GlassGroup, type GlassOption } from "./GlassSelect";
import { useTheme } from "./theme";
import { dotColors } from "./palette";
import { color, displayPlan, manufacturer, planKey, price, tr } from "./domain";

export { planKey };
/** Model-select value that stands for every model of the chosen plan. */
export const ALL_MODELS = "*";

/** Plans offered by the pickers, grouped by channel for the group headers. */
export function planOptions(points: Point[]) {
  const plans = new Map<string, Point[]>();
  for (const p of points)
    if (!plans.get(planKey(p))?.some((q) => q.id === p.id))
      plans.set(planKey(p), [...(plans.get(planKey(p)) ?? []), p]);
  const channels = new Map<string, string[]>();
  for (const [key, ps] of plans)
    channels.set(ps[0].channel, [...(channels.get(ps[0].channel) ?? []), key]);
  for (const keys of channels.values())
    keys.sort(
      (a, b) =>
        (plans.get(a)![0].price_usd ?? Infinity) - (plans.get(b)![0].price_usd ?? Infinity) ||
        a.localeCompare(b),
    );
  return { plans, channels, channelOrder: [...channels.keys()].sort((a, b) => a.localeCompare(b)) };
}

/**
 * Two dependent pickers: a plan first, then one of its models. Nothing is
 * chosen until the user has picked both.
 */
export default function PlanModelPicker({
  options,
  plan,
  model,
  lang: langProp,
  zh,
  allowAll = false,
  onPlan,
  onModel,
}: {
  options: ReturnType<typeof planOptions>;
  plan: string;
  model: string;
  lang?: Lang;
  zh?: boolean;
  allowAll?: boolean;
  onPlan: (plan: string) => void;
  onModel: (model: string) => void;
}) {
  const lang: Lang = langProp ?? (zh ? "zh" : "en");
  const t = (en: string, cn: string, ja: string) => tr(lang, en, cn, ja);
  const dark = useTheme() === "dark";
  const models = [...(options.plans.get(plan) ?? [])].sort((a, b) =>
    a.model_display.localeCompare(b.model_display),
  );
  const planGroups: GlassGroup[] = options.channelOrder.map((c) => {
    const first = options.plans.get(options.channels.get(c)![0])![0];
    return {
      label: c,
      icon: <i className="gs-dot" style={{ background: dotColors(color(first), dark).fill }} />,
      options: options.channels.get(c)!.map((key) => {
        const p = options.plans.get(key)![0];
        return {
          value: key,
          label: displayPlan(p.plan, lang),
          hint: `${price(p.price_usd)}${t("/mo", "/月", "/月")}`,
        };
      }),
    };
  });
  const modelOptions: GlassOption[] = [
    ...(allowAll && models.length > 1
      ? [
          {
            value: ALL_MODELS,
            label: t(
              `All models in this plan (${models.length})`,
              `该套餐全部模型（${models.length}）`,
              `このプランの全モデル（${models.length}）`,
            ),
          },
        ]
      : []),
    ...models.map((m) => ({
      value: m.id,
      label: m.model_display,
      icon: <ProviderLogo provider={manufacturer(m.vendor)} size={18} />,
    })),
  ];
  return (
    <>
      <label>
        <span className="sr-only">{t("Plan", "套餐", "プラン")}</span>
        <GlassSelect
          value={plan}
          groups={planGroups}
          onChange={onPlan}
          placeholder={t("Choose a plan…", "选择套餐…", "プランを選択…")}
          ariaLabel={t("Plan", "套餐", "プラン")}
          searchable
          searchPlaceholder={t("Search plans or channels…", "搜索套餐或渠道…", "プラン・チャネルを検索…")}
          emptyText={t("No matches", "无匹配", "該当なし")}
        />
      </label>
      <label>
        <span className="sr-only">{t("Model", "模型", "モデル")}</span>
        <GlassSelect
          value={model}
          groups={[{ label: "", options: modelOptions }]}
          onChange={onModel}
          placeholder={
            plan
              ? t("Choose a model…", "选择模型…", "モデルを選択…")
              : t("Plan first", "先选套餐", "先にプランを選択")
          }
          ariaLabel={t("Model", "模型", "モデル")}
          disabled={!plan}
          emptyText={t("No matches", "无匹配", "該当なし")}
        />
      </label>
    </>
  );
}
