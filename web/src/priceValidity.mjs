export const isPriceDate = day => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)
  && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
// Inclusive calendar-day validity. Undated legacy variants remain applicable.
export const isPriceVariantActive = (variant, asOf) =>
  (!variant.validFrom || variant.validFrom <= asOf) && (!variant.validUntil || asOf <= variant.validUntil);

// A subscription's calculation can use discounted credits or cache writes.
// Those rates have no standing as an upstream API price.
export const hasReferencePrice = point => Boolean(point.list_price)
  && point.price_origin !== 'maintained-plan' && point.price_origin !== 'maintained-estimate';

