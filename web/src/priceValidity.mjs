export const isPriceDate = day => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)
  && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
// Resolve offers on the billing day published by each provider. Explicit dates
// are already billing days. Other catalogs retain UTC boundaries.
export function apiPriceDay(model, instant = new Date()) {
  if (model.startsWith('ling-'))
    return new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Shanghai'}).format(instant);
  return model.startsWith('subq-')
    ? new Intl.DateTimeFormat('sv-SE', {timeZone: 'America/Los_Angeles'}).format(instant)
    : instant.toISOString().slice(0, 10);
}
// Inclusive calendar-day validity. Undated legacy variants remain applicable.
export const isPriceVariantActive = (variant, asOf) =>
  (!variant.validFrom || variant.validFrom <= asOf) && (!variant.validUntil || asOf <= variant.validUntil);

// A subscription's calculation can use discounted credits or cache writes.
// Those rates have no standing as an upstream API price.
export const hasReferencePrice = point => Boolean(point.list_price)
  && point.price_origin !== 'maintained-plan' && point.price_origin !== 'maintained-estimate';

