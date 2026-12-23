/** Pure odds maths. Every function returns null instead of guessing when input is missing. */
export type Odds = number | null;

export const toDecimal = (a: Odds): number | null =>
  a == null || !Number.isFinite(a) || Math.abs(a) < 100 ? null : a > 0 ? 1 + a / 100 : 1 + 100 / -a;

export const toAmerican = (d: number | null): number | null =>
  d == null || !(d > 1) ? null : d >= 2 ? Math.round((d - 1) * 100) : Math.round(-100 / (d - 1));

export const implied = (a: Odds): number | null => {
  const d = toDecimal(a);
  return d == null ? null : 1 / d;
};

/** Removes the bookmaker margin from a two-way price. Null unless both sides are priced. */
export function noVig(over: Odds, under: Odds): { over: number; under: number; hold: number } | null {
  const o = implied(over), u = implied(under);
  if (o == null || u == null) return null;
  const s = o + u;
  return { over: o / s, under: u / s, hold: s - 1 };
}

/** Expected profit per 1 unit staked. */
export const ev = (p: number, a: Odds): number | null => {
  const d = toDecimal(a);
  return d == null ? null : p * d - 1;
};

/** Profit in units for a settled bet. */
export function profit(result: 'win' | 'loss' | 'push' | 'void', a: Odds, stake: number): number | null {
  if (result === 'push' || result === 'void') return 0;
  if (result === 'loss') return -stake;
  const d = toDecimal(a);
  return d == null ? null : stake * (d - 1);
}

export const parlayDecimal = (legs: Odds[]): number | null =>
  legs.reduce<number | null>((acc, a) => {
    const d = toDecimal(a);
    return acc == null || d == null ? null : acc * d;
  }, 1);

/** Reads a typed price in either style: -110, +120, 1.91 or 2.2. */
export function parsePrice(x: string): number | null {
  const s = x.trim(), n = Number(s);
  return /^\d+([.,]\d+)?$/.test(s) && n > 1 && n < 100 ? toAmerican(n) : parseAmerican(s);
}

export function parseAmerican(x: unknown): number | null {
  if (x == null) return null;
  const s = String(x).trim().toUpperCase();
  if (s === 'EVEN' || s === 'EV') return 100;
  const n = Number(s.replace('+', ''));
  return Number.isFinite(n) && Math.abs(n) >= 100 ? Math.round(n) : null;
}
