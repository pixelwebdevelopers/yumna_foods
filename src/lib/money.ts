/**
 * Exact money arithmetic using integer cents (paisas) to prevent IEEE-754 floating-point drift.
 */

export function toCents(value: number | string): number {
  const num = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function toDecimalString(cents: number): string {
  return (Math.round(cents) / 100).toFixed(2);
}

export function formatMoney(value: number | string, symbol = "Rs."): string {
  const num = typeof value === "string" ? Number(value) : value;
  const safe = Number.isFinite(num) ? num : 0;
  const formatted = safe.toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${symbol} ${formatted}`;
}
