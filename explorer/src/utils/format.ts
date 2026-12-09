/** Prints a number without float noise (55, 55.5), or an en dash when it is missing. Never prints 0 for a missing value. */
export function fmtNum(v: number | undefined | null, digits = 2): string {
  if (v === undefined || v === null || !Number.isFinite(v)) return '–';
  return String(Math.round(v * 10 ** digits) / 10 ** digits);
}
