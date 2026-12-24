import type { League } from './markets.ts';
import { toDecimal } from './odds.ts';
import type { Ladder, Main, Rung } from './quote.ts';

/**
 * A book's full-game ladders. `margin` is the spread written as the home side's winning margin, so a home line of -4.5
 * and an away line of +4.5 are both the rung 4.5: the first price is the home side, the second the away side. That makes
 * it behave like any over and under. `home` and `away` are team totals.
 */
export type GameLadders = Partial<Record<'margin' | 'total' | 'home' | 'away', Rung[]>>;
export type LineKind = 'spread' | 'total' | 'teamTotal';

/** Reads "+15.5", "+26.6", "-3", "15.5" or "pk". Null when it is not a line. */
export function readLine(s: string, spread: boolean): number | null {
  const t = s.trim().replace(/[\u2212\u2013]/g, '-').replace(',', '.'); if (spread && /^(pk|pick|even)$/i.test(t)) return 0;
  if (!/^[+-]?\d+(\.\d+)?$/.test(t)) return null;
  const n = Math.round(Number(t) * 100) / 100 || 0;
  return spread ? (Math.abs(n) <= 80 ? n : null) : n > 0 && n <= 400 ? n : null;
}
/** Each book's ladder for one kind of line. */
export const laddersFor = (all: { b: string; j: GameLadders }[], k: keyof GameLadders): Ladder[] => all.map((x) => ({ b: x.b, r: x.j[k] ?? [] })).filter((x) => x.r.length);
/** The main line the game page already shows, in the same shape. */
export function mainFor(c: any, book: string | null, k: keyof GameLadders): Main[] {
  if (!c || !book) return [];
  if (k === 'margin') return c.spread == null ? [] : [{ b: book, l: -c.spread || 0, o: c.sh ?? null, u: c.sa ?? null }];
  return k === 'total' && c.total != null ? [{ b: book, l: c.total, o: c.o ?? null, u: c.u ?? null }] : [];
}
export const BOOK_ORDER = ['DraftKings', 'Unibet', 'Bovada', 'Polymarket'] as const;
/** Canonicalize provider spelling differences (e.g. ESPN's "Draft Kings" -> "DraftKings"). */
export const normBook = (b: string) => (b.replace(/\s+/g, '').toLowerCase() === 'draftkings' ? 'DraftKings' : b);
/** Main (most balanced two-way) line from every bookmaker offering this game-line market. */
export function bookMainLines(c: any, book: string | null, lad: { b: string; j: GameLadders }[] = [], k: 'margin' | 'total'): Main[] {
  const out = new Map<string, Main>();
  for (const m of mainFor(c, book, k)) { const nb = normBook(m.b); out.set(nb, { ...m, b: nb }); }
  for (const x of laddersFor(lad, k)) {
    const nb = normBook(x.b);
    if (out.has(nb)) continue;
    let best: Rung | null = null, diff = Infinity;
    for (const r of x.r) {
      if (r[1] == null || r[2] == null) continue;
      const d = Math.abs(Math.log((toDecimal(r[1]) ?? 1) / (toDecimal(r[2]) ?? 1)));
      if (d < diff) { diff = d; best = r; }
    }
    if (best) out.set(nb, { b: nb, l: best[0], o: best[1], u: best[2] ?? null });
  }
  const rank = (b: string) => { const i = (BOOK_ORDER as readonly string[]).indexOf(b); return i < 0 ? 99 : i; };
  return [...out.values()].sort((a, b) => rank(a.b) - rank(b.b) || a.b.localeCompare(b.b));
}
/** Wins, losses and pushes of a number against finished games. */
export function record(v: number[], line: number, over: boolean): { w: number; l: number; p: number } {
  const hi = v.filter((x) => x > line).length, lo = v.filter((x) => x < line).length;
  return { w: over ? hi : lo, l: over ? lo : hi, p: v.length - hi - lo };
}
export const usualLine = (l: League, k: keyof GameLadders) => (k === 'margin' ? 0 : l === 'NBA' ? (k === 'total' ? 225.5 : 112.5) : k === 'total' ? 44.5 : 21.5);
