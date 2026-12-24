import { statValue, type League, type StatLine } from './markets.ts';
import { noVig, parlayDecimal, toDecimal, type Odds } from './odds.ts';

export type Result = 'win' | 'loss' | 'push' | 'void' | 'pending';
export interface Leg { kind: 'prop' | 'spread' | 'total' | 'ml' | 'teamTotal'; g: string; league: League; label: string; sub: string; side: 'over' | 'under' | 'home' | 'away'; team?: 'home' | 'away'; line: number | null; odds: Odds; book: string | null; p?: string; m?: string; start: number }
export interface Bet { id: string; at: number; type: 'single' | 'parlay' | 'ladder'; legs: Leg[]; /** Units. */ stake: number; /** Money, when the bet was tracked. Older bets only have units. */ amt?: number; odds: Odds; manual?: Result; group?: string }
export interface TrackGame { state: string; start: number; detail: string | null; home: string; away: string; hs: number | null; as: number | null; final: boolean; close: any; ts?: number | null; /** Players on the floor right now. */ on?: string[]; p: Record<string, { s: StatLine | null; /** Where each asked-for number is heading, an estimate. */ e?: Record<string, number | null>; official: boolean; listed: boolean; line: Record<string, [number, number | null, number | null]> }> }
export interface LegState { r: Result; now: number | null; note: string | null; live: boolean; /** Settled in all but name while the game goes on: `hit` cannot lose any more, `out` cannot win. The final box score still decides. */ sure?: 'hit' | 'out' | null }
/** Yards can go down again, so a yardage prop is never called early. Everything else that is counted only goes up. */
const rises = (m: string) => !/yds|kpts|fpts/i.test(m);
/** Where a number stands against a line. During a game only going past the line is certain. */
export const standing = (v: number, line: number, on: boolean): 'over' | 'under' | 'push' | null => (v > line ? 'over' : on ? null : v < line ? 'under' : 'push');

const cmp = (v: number, line: number, over: boolean): Result => (v === line ? 'push' : v > line === over ? 'win' : 'loss');
const early = (l: Leg, v: number, up: boolean): 'hit' | 'out' | null => (!up || l.line == null || v <= l.line ? null : l.side === 'over' ? 'hit' : 'out');
export function gradeLeg(l: Leg, t: TrackGame | undefined): LegState {
  const no = (note: string | null = null, now: number | null = null, live = false): LegState => ({ r: 'pending', now, note, live });
  if (!t) return no();
  if (t.state === 'off') return { r: 'void', now: null, note: 'Game postponed or cancelled', live: false };
  if (t.state === 'pre') return no();
  const live = !t.final;
  if (l.kind === 'prop') {
    const x = t.p[l.p!];
    const sat = !!x?.s?.dnp || (l.league === 'NBA' && x?.s && !(x.s.min > 0));
    if (t.final && x?.official && (!x.listed || sat)) return l.league === 'NBA' || sat ? { r: 'void', now: null, note: 'Did not play', live: false } : no('No official stats for this player. Settle it by hand.');
    if (!x?.s || sat) return no(live ? 'Not on the floor yet' : 'Waiting for the box score', null, live);
    const v = statValue(l.league, x.s, l.m!);
    if (v == null) return no('This stat was not recorded for this game. Settle it by hand.', null, live);
    if (live) return { ...no(null, v, true), sure: early(l, v, rises(l.m!)) };
    if (!x.official) return no('Final score in, waiting for official stats', v);
    return { r: cmp(v, l.line!, l.side === 'over'), now: v, note: null, live: false };
  }
  if (t.hs == null || t.as == null) return no();
  const m = t.hs - t.as, home = l.side === 'home';
  const v = l.kind === 'total' ? t.hs + t.as : l.kind === 'teamTotal' ? (l.team === 'home' ? t.hs : t.as) : home ? m : -m;
  if (live) return { ...no(null, v, true), sure: l.kind === 'total' || l.kind === 'teamTotal' ? early(l, v, true) : null };
  const r: Result = l.kind === 'ml' ? (v > 0 ? 'win' : v < 0 ? 'loss' : 'push') : l.kind === 'spread' ? cmp(v + l.line!, 0, true) : cmp(v, l.line!, l.side === 'over');
  return { r, now: v, note: null, live: false };
}
export function gradeBet(b: Bet, legs: LegState[]): { r: Result; dec: number | null; pnl: number | null } {
  const own = toDecimal(b.odds), price = b.legs.length > 1 ? own ?? parlayDecimal(b.legs.map((l) => l.odds)) : own ?? toDecimal(b.legs[0].odds);
  const done = (r: Result, dec = price) => ({ r, dec, pnl: r === 'win' ? (dec == null ? null : b.stake * (dec - 1)) : r === 'loss' ? -b.stake : r === 'pending' ? null : 0 });
  if (b.manual) return done(b.manual);
  if (legs.some((x) => x.r === 'loss')) return done('loss');
  if (legs.some((x) => x.r === 'pending')) return done('pending');
  const won = b.legs.filter((_, i) => legs[i].r === 'win');
  if (!won.length) return done(legs.some((x) => x.r === 'push') ? 'push' : 'void');
  // A pushed or voided parlay leg drops out and the rest are repriced. Fewer legs can never pay more than the price taken.
  if (won.length === b.legs.length) return done('win');
  const rest = parlayDecimal(won.map((l) => l.odds)); return done('win', rest != null && price != null ? Math.min(rest, price) : rest);
}
/** What the legs multiply to when that is nowhere near the price saved for the parlay, which usually means one was typed wrong. */
export function mismatch(b: Pick<Bet, 'legs' | 'odds'>): number | null {
  const own = toDecimal(b.odds), all = parlayDecimal(b.legs.map((l) => l.odds)); if (b.legs.length < 2 || own == null || all == null) return null;
  const x = (all - 1) / (own - 1); return x > 3 || x < 1 / 3 ? all : null;
}
/** Closing-line value: what your price was worth against the last number before the game. */
export function clv(l: Leg, t: TrackGame | undefined): { line: number; dl: number; ev: number | null } | null {
  if (!t || t.state === 'pre' || l.kind === 'ml' || l.line == null) return null;
  let c: [number, number | null, number | null] | null = null, sign = 1;
  if (l.kind === 'prop') { c = t.p[l.p!]?.line[l.m!] ?? null; sign = l.side === 'over' ? 1 : -1; }
  else if (l.kind === 'total' && t.close?.total != null) { c = [t.close.total, t.close.o, t.close.u]; sign = l.side === 'over' ? 1 : -1; }
  else if (l.kind === 'spread' && t.close?.spread != null) { const h = l.side === 'home'; c = [h ? t.close.spread : -t.close.spread || 0, h ? t.close.sh : t.close.sa, h ? t.close.sa : t.close.sh]; sign = -1; }
  if (!c) return null;
  const nv = noVig(c[1], c[2]), d = toDecimal(l.odds), p = nv && (l.kind === 'spread' || l.side === 'over' ? nv.over : nv.under);
  return { line: c[0], dl: sign * (c[0] - l.line), ev: c[0] === l.line && p && d ? p * d - 1 : null };
}
