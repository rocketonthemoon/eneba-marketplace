// Money on the frontend is integer cents from the API, never floats
// (api-contracts.md). Formatting happens only at the edge, here.

const EUR = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });

/** 1999 → "€19.99". */
export function formatCents(cents: number): string {
  return EUR.format(cents / 100);
}

/**
 * The discount shown next to a struck-through original price, as a whole
 * percent: 4999 down from 5999 → 17. Null when there is no real discount.
 */
export function discountPercent(priceCents: number, originalPriceCents: number | null): number | null {
  if (originalPriceCents === null || originalPriceCents <= priceCents || originalPriceCents <= 0) return null;
  return Math.round(((originalPriceCents - priceCents) / originalPriceCents) * 100);
}

/** "12.50" or "12,5" typed by a buyer → 1250 cents; null when it is not a price. */
export function eurosToCents(input: string): number | null {
  const text = input.trim().replace(',', '.');
  if (!/^\d{1,7}(\.\d{0,2})?$/.test(text)) return null;
  const [whole, frac = ''] = text.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

/** 1250 → "12.5" for an input box; whole euros without decimals. */
export function centsToEuroInput(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace(/0$/, '');
}
