export function isPriceDate(day: unknown): day is string;
export function hasReferencePrice(point: { list_price?: unknown; price_origin?: string }): boolean;
export function isPriceVariantActive(variant: { validFrom?: string; validUntil?: string }, asOf: string): boolean;
