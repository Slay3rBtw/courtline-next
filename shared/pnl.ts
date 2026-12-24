/** Profit and loss from graded bets: day by day, in streaks, and split any way the person likes. */
import type { Result } from './grade.ts';

export interface Settled { id: string; /** Start of the bet's last game. */ t: number; r: Result; /** Won or lost, in whatever the person bets in. */ gain: number; size: number }
export interface Day { k: string; gain: number; size: number; w: number; l: number; n: number }
/** The person's own calendar day, as 2026-12-24. */
export const dayKey = (t: number) => { const d = new Date(t), p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
export const RANGES = [['today', 'Today'], ['yday', 'Yesterday'], ['7', '7 days'], ['30', '30 days'], ['month', 'This month'], ['', 'All time']] as const;
export type Range = (typeof RANGES)[number][0];
/** First and last moment of a range. */
export function span(r: Range, now = Date.now()): [number, number] {
  const d = new Date(now), at = (back: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime();
  return r === 'today' ? [at(0), at(-1)] : r === 'yday' ? [at(1), at(0)] : r === '7' ? [at(6), at(-1)] : r === '30' ? [at(29), at(-1)] : r === 'month' ? [new Date(d.getFullYear(), d.getMonth(), 1).getTime(), at(-1)] : [-Infinity, Infinity];
}
export const within = (t: number, [a, b]: [number, number]) => t >= a && t < b;
const push = (d: Day, x: Settled) => { d.n++; d.gain += x.gain; if (x.r === 'win') d.w++; if (x.r === 'loss') d.l++; if (x.r === 'win' || x.r === 'loss') d.size += x.size; return d; };
const blank = (k: string): Day => ({ k, gain: 0, size: 0, w: 0, l: 0, n: 0 });
export const total = (a: Settled[]) => a.reduce(push, blank(''));
/** One entry for each day with a settled bet, oldest first. */
export function days(a: Settled[]): Day[] { const m = new Map<string, Day>(); for (const x of a) { const k = dayKey(x.t); push(m.get(k) ?? m.set(k, blank(k)).get(k)!, x); } return [...m.values()].sort((x, y) => (x.k < y.k ? -1 : 1)); }
/** The same numbers under any heading, best first. */
export function split<T extends Settled>(a: T[], by: (x: T) => string | null): Day[] { const m = new Map<string, Day>(); for (const x of a) { const k = by(x); if (k != null) push(m.get(k) ?? m.set(k, blank(k)).get(k)!, x); } return [...m.values()].sort((x, y) => y.gain - x.gain); }
/** Wins or losses in a row up to the latest bet. Pushes and voids are skipped. */
export function streak(a: Settled[]): { r: 'win' | 'loss'; n: number } | null { const s = [...a].sort((x, y) => y.t - x.t).filter((x) => x.r === 'win' || x.r === 'loss'); if (!s.length) return null; let n = 1; while (n < s.length && s[n].r === s[0].r) n++; return { r: s[0].r as 'win' | 'loss', n }; }
/** The weeks of a month, Monday first, padded with nulls so every row has seven days. */
export function month(y: number, m: number): (string | null)[][] {
  const n = new Date(y, m + 1, 0).getDate(), lead = (new Date(y, m, 1).getDay() + 6) % 7, a: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => dayKey(new Date(y, m, i + 1, 12).getTime()))]; while (a.length % 7) a.push(null);
  return Array.from({ length: a.length / 7 }, (_, i) => a.slice(i * 7, i * 7 + 7));
}
