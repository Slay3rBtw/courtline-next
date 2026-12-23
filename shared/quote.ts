import { implied, noVig, toAmerican, toDecimal, type Odds } from './odds.ts';

/** One rung of a book's ladder: line, over price, under price. A missing side is null or left out. */
export type Rung = [number, Odds, Odds?];
/** A book's main line, as the player page gets it. */
export interface Main { b: string; l: number; o: Odds; u: Odds }
export interface Ladder { b: string; r: Rung[] }
export interface Real { b: string; a: number }

const logit = (p: number) => Math.log(p / (1 - p)), expit = (x: number) => 1 / (1 + Math.exp(-x));

/**
 * Drops prices that contradict the rest of their ladder. An over can only get longer as the line rises, so a feed that
 * lists 5+ touchdowns at -1000 above 2+ at +100 has a mistake in it. Keeps the longest run that makes sense.
 */
export function sane(rows: Rung[]): Rung[] {
  const a = [...rows].sort((x, y) => x[0] - y[0]);
  const keep = (side: 1 | 2) => {
    const v = a.map((r, i) => [i, implied(r[side] ?? null)] as const).filter((x): x is readonly [number, number] => x[1] != null), n = v.map(() => 1), from = v.map(() => -1);
    // Two points of slack, because a book's main line and its ladder carry different margins.
    v.forEach(([, p], i) => { for (let j = 0; j < i; j++) if ((side === 1 ? p <= v[j][1] + 0.02 : p >= v[j][1] - 0.02) && n[j] + 1 > n[i]) { n[i] = n[j] + 1; from[i] = j; } });
    const out = new Set<number>(); let k = n.indexOf(Math.max(...n)); while (k >= 0) { out.add(v[k][0]); k = from[k]; }
    return out;
  };
  const o = keep(1), u = keep(2);
  return a.map((r, i) => [r[0], o.has(i) ? r[1] : null, u.has(i) ? r[2] ?? null : null] as Rung).filter((r) => r[1] != null || r[2] != null);
}

/** Every price a book really offers at exactly this line, best first. */
export function realPrices(side: 'over' | 'under', line: number, books: Main[], ladders: Ladder[]): Real[] {
  const best = new Map<string, number>(), k = side === 'over' ? 1 : 2;
  const add = (b: string, a: Odds | undefined) => { if (a != null && (toDecimal(a) ?? 0) > (toDecimal(best.get(b) ?? null) ?? 0)) best.set(b, a); };
  // The main line is the price on the book's own page, so it wins over the ladder where both list the same number.
  for (const x of books) if (x.l === line) add(x.b, side === 'over' ? x.o : x.u);
  const main = new Set(best.keys());
  for (const x of ladders) if (!main.has(x.b)) for (const r of x.r) if (r[0] === line) add(x.b, r[k]);
  return [...best].map(([b, a]) => ({ b, a })).sort((x, y) => toDecimal(y.a)! - toDecimal(x.a)!);
}

/** The nearest lines below and above that have a real price on this side. */
export function nearest(side: 'over' | 'under', line: number, books: Main[], ladders: Ladder[]): { l: number; a: number; b: string }[] {
  const L = new Set<number>(); for (const x of books) L.add(x.l); for (const x of ladders) for (const r of x.r) L.add(r[0]);
  const s = [...L].sort((a, b) => a - b).map((l) => ({ l, ...realPrices(side, l, books, ladders)[0] })).filter((x) => x.a != null);
  return [s.filter((x) => x.l < line).at(-1), s.find((x) => x.l > line)].filter((x) => x != null);
}

/**
 * Fair chance of the over at any half-point line, read from the books' own prices with their margin taken out.
 * Between two priced lines it is interpolated; outside the priced range there is no answer. It is an estimate, never an offer.
 */
export function fairOver(line: number, books: Main[], ladders: Ladder[]): number | null {
  const at = new Map<number, number[]>(), put = (l: number, x: number) => { if (Number.isFinite(x)) (at.get(l) ?? at.set(l, []).get(l)!).push(x); };
  for (const b of new Set([...books, ...ladders].map((x) => x.b))) {
    const rows = new Map<number, [Odds, Odds]>();
    for (const x of ladders) if (x.b === b) for (const r of x.r) rows.set(r[0], [r[1], r[2] ?? null]);
    for (const x of books) if (x.b === b) rows.set(x.l, [x.o ?? rows.get(x.l)?.[0] ?? null, x.u ?? rows.get(x.l)?.[1] ?? null]);
    // How far this book shades its overs, from the lines where it prices both sides. Without one there is no honest way to remove the margin.
    const two = [...rows].flatMap(([l, [o, u]]) => { const f = noVig(o, u); return f ? [{ l, f: logit(f.over), cut: logit(implied(o)!) - logit(f.over) }] : []; });
    if (!two.length) continue;
    const cut = two.reduce((q, x) => q + x.cut, 0) / two.length, done = new Set(two.map((x) => x.l));
    for (const x of two) put(x.l, x.f);
    for (const [l, [o]] of rows) if (!done.has(l) && o != null) put(l, logit(implied(o)!) - cut);
  }
  const p = [...at].map(([l, v]) => [l, v.reduce((a, b) => a + b, 0) / v.length] as const).sort((a, b) => a[0] - b[0]);
  const i = p.findIndex((x) => x[0] >= line); if (i < 0) return null;
  if (p[i][0] === line) return expit(p[i][1]);
  // A whole number can push, which the prices around it say nothing about.
  if (!i || Number.isInteger(line)) return null;
  const [a, b] = [p[i - 1], p[i]];
  return expit(a[1] + ((b[1] - a[1]) * (line - a[0])) / (b[0] - a[0]));
}
export const fairOdds = (p: number | null): number | null => (p == null || p < 0.02 || p > 0.98 ? null : toAmerican(1 / p));
