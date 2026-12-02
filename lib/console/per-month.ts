/** Yearly price as a monthly figure, e.g. 144 -> "$12", 374 -> "$31.17". */
export function perMonth(yearly: number): string {
  const m = Math.round((yearly / 12) * 100) / 100;
  return Number.isInteger(m) ? `$${m}` : `$${m.toFixed(2)}`;
}
