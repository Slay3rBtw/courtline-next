/** Every filter for the props lists, described as data. The drawer, the pills and the matching all read from the same list. */
import { ChevronDown, RotateCcw, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FOE } from '../shared/foe.ts';
import type { League } from '../shared/markets.ts';
import { implied, toAmerican, toDecimal } from '../shared/odds.ts';
import { odds, ord, sgn, team } from './lib.ts';
import { CUTS, LETTERS, Pop, Seg } from './ui.tsx';

export type Side = 'over' | 'under';
interface Ctx { r: any; p: any; g: any; t: any; side: Side; so: 0 | 1; l: League }
interface Num { k: string; n: string; tip?: string; get: (c: Ctx) => number | null; step: number; fmt: (v: number) => string; lo?: number; hi?: number; only?: League; rank?: true }
interface Pick { k: string; n: string; tip?: string; o: [string, string][]; is: (c: Ctx, v: string) => boolean; only?: League; /** Each choice holds the one before it, so only one can be on. */ nest?: true }
type F = Num | Pick;
const rate = (h: any, so: number) => (h?.[2] ? (100 * h[so]) / h[2] : null), pc = (v: number) => `${Math.round(v)}%`, sp = (v: number) => `${sgn(v, 0)}%`, whole = (v: number) => String(Math.round(v)), one = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
const gap = (v: number | null, line: number, side: Side) => (v == null ? null : (((v - line) / Math.max(1, line)) * 100) * (side === 'over' ? 1 : -1));
const mine = (g: any, home: boolean) => { const s = g?.odds?.close?.spread; return s == null ? null : home ? s : -s || 0; };
const swing = (v: (number | null)[]) => { const a = v.filter((x): x is number => x != null); if (a.length < 6) return null; const m = a.reduce((x, y) => x + y, 0) / a.length; return m > 0 ? (100 * Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length)) / m : null; };
const last = (c: Ctx, n: number) => { const a = (c.r.vals as (number | null)[]).filter((x): x is number => x != null).slice(-n); return a.length < Math.min(n, 5) ? null : a; }, avgOf = (a: number[] | null) => (a ? a.reduce((x, y) => x + y, 0) / a.length : null);
const move = (c: Ctx) => { const b = c.r.books.filter((x: any) => x.l0 != null); if (!b.length) return null; const d = b.reduce((a: number, x: any) => (Math.abs(x.l - x.l0) > Math.abs(a) ? x.l - x.l0 : a), 0); return c.side === 'over' ? d : -d; };

interface Group { n: string; f: F[] }
const BASE: Group[] = [
  { n: 'Hit rate', f: [
    { k: 'l5', n: 'Last 5 games', get: (c) => rate(c.r.l5, c.so), step: 10, lo: 0, hi: 100, fmt: pc },
    { k: 'l10', n: 'Last 10 games', get: (c) => rate(c.r.l10, c.so), step: 5, lo: 0, hi: 100, fmt: pc },
    { k: 'l15', n: 'Last 15 games', get: (c) => rate(c.r.l15, c.so), step: 5, lo: 0, hi: 100, fmt: pc },
    { k: 'l20', n: 'Last 20 games', get: (c) => rate(c.r.l20, c.so), step: 5, lo: 0, hi: 100, fmt: pc },
    { k: 'l30', n: 'Last 30 games', get: (c) => rate(c.r.l30, c.so), step: 5, lo: 0, hi: 100, fmt: pc },
    { k: 'sz', n: 'This season', get: (c) => rate(c.r.sz, c.so), step: 5, lo: 0, hi: 100, fmt: pc },
    { k: 'ls', n: 'Last season', get: (c) => rate(c.r.ls, c.so), step: 5, lo: 0, hi: 100, fmt: pc },
    { k: 'ven', n: 'Home or away, like this game', tip: 'This season, at home if the game is at home, on the road if it is away', get: (c) => rate(c.r.ven, c.so), step: 5, lo: 0, hi: 100, fmt: pc },
    { k: 'h2h', n: 'Against this opponent', get: (c) => rate(c.r.h2h, c.so), step: 5, lo: 0, hi: 100, fmt: pc },
    { k: 'st', n: 'Games in a row', tip: 'Current streak on this side of the line', get: (c) => (c.r.st == null ? null : Math.max(0, c.so ? -c.r.st : c.r.st)), step: 1, lo: 0, hi: 12, fmt: whole },
    { k: 'hot', n: 'Last 5 against the season', tip: 'Hit rate over the last 5, minus the season hit rate', get: (c) => { const a = rate(c.r.l5, c.so), b = rate(c.r.sz, c.so); return a == null || b == null ? null : a - b; }, step: 5, lo: -100, hi: 100, fmt: sp },
    { k: 'edge', n: 'Last 20 against the price', tip: 'Hit rate over the last 20, minus how often the price needs to win', get: (c) => { const a = rate(c.r.l20, c.so), b = implied(c.r[c.side]?.a ?? null); return a == null || b == null ? null : a - 100 * b; }, step: 5, lo: -50, hi: 50, fmt: sp },
    { k: 'ng', n: 'Games this season', tip: 'Skip players with a small sample', get: (c) => c.r.sz?.[2] ?? 0, step: 1, lo: 0, fmt: whole },
  ] },
  { n: 'Line and price', f: [
    { k: 'line', n: 'Line', get: (c) => c.r.line, step: 0.5, lo: 0, fmt: one },
    { k: 'pr', n: 'Best price', get: (c) => { const d = toDecimal(c.r[c.side]?.a ?? null); return d == null ? null : Math.min(5, d); }, step: 0.05, lo: 1.1, hi: 5, fmt: (v) => (v >= 5 ? `${odds(400)} and up` : odds(toAmerican(v))) },
    { k: 'need', n: 'Price needs to win', tip: 'How often the best price has to win to break even', get: (c) => { const x = implied(c.r[c.side]?.a ?? null); return x == null ? null : 100 * x; }, step: 1, lo: 0, hi: 100, fmt: pc },
    { k: 'fair', n: 'Fair chance from the books', tip: 'The books\' chance for this side with their cut taken out', get: (c) => (c.r.mkt == null ? null : 100 * (c.so ? 1 - c.r.mkt : c.r.mkt)), step: 1, lo: 0, hi: 100, fmt: pc },
    { k: 'ev', n: 'Value', tip: 'Expected return of the best price against the fair price. Most are below zero.', get: (c) => (c.r[c.side]?.ev == null ? null : Math.max(-20, Math.min(20, 100 * c.r[c.side].ev))), step: 1, lo: -20, hi: 20, fmt: sp },
    { k: 'mv', n: 'Line movement', o: [['with', 'Your way'], ['against', 'Against you'], ['none', 'No move']], is: (c, v) => { const m = move(c); return v === 'none' ? m === 0 : m != null && (v === 'with' ? m > 0 : m < 0); } },
    { k: 'dis', n: 'Books', o: [['split', 'Lines differ'], ['same', 'All agree']], is: (c, v) => c.r.books.length > 1 && (new Set(c.r.books.map((b: any) => b.l)).size > 1) === (v === 'split') },
    { k: 'nb', n: 'Priced by at least', nest: true, o: [['2', '2 books'], ['3', '3 books']], is: (c, v) => c.r.books.length >= Number(v) },
  ] },
  { n: 'Averages and role', f: [
    { k: 'avg', n: 'Season average against the line', get: (c) => gap(c.r.avg, c.r.line, c.side), step: 5, lo: -60, hi: 60, fmt: sp },
    { k: 'med', n: 'Median against the line', get: (c) => gap(c.r.med, c.r.line, c.side), step: 5, lo: -60, hi: 60, fmt: sp },
    { k: 'proj', n: 'Projection against the line', tip: 'Closing lines have been more accurate than our projection', get: (c) => gap(c.r.proj, c.r.line, c.side), step: 5, lo: -60, hi: 60, fmt: sp },
    { k: 'a5', n: 'Last 5 average against the line', get: (c) => gap(avgOf(last(c, 5)), c.r.line, c.side), step: 5, lo: -60, hi: 60, fmt: sp },
    { k: 'a10', n: 'Last 10 average against the line', get: (c) => gap(avgOf(last(c, 10)), c.r.line, c.side), step: 5, lo: -60, hi: 60, fmt: sp },
    { k: 'worst', n: 'Worst of the last 10 against the line', tip: 'Zero or more means every one of the last 10 got there', get: (c) => { const a = last(c, 10); return a && gap(c.so ? Math.max(...a) : Math.min(...a), c.r.line, c.side); }, step: 5, lo: -100, hi: 60, fmt: sp },
    { k: 'cv', n: 'Game-to-game swing', tip: 'How much results jump around over the last 10. Lower is steadier.', get: (c) => swing(c.r.vals), step: 5, lo: 0, hi: 120, fmt: pc },
    { k: 'min', n: 'Minutes, last 10', get: (c) => c.p.mins, step: 1, lo: 0, hi: 42, fmt: whole, only: 'NBA' },
    { k: 'snp', n: 'Snaps, last 10', get: (c) => c.p.mins, step: 5, lo: 0, hi: 80, fmt: whole, only: 'NFL' },
    { k: 'mt', n: 'Change in minutes', tip: 'Last 5 games compared with the season', get: (c) => c.p.mt ?? null, step: 1, lo: -12, hi: 12, fmt: (v) => sgn(v, 0), only: 'NBA' },
    { k: 'mt', n: 'Change in share of snaps', tip: 'Last 5 games compared with the season', get: (c) => c.p.mt ?? null, step: 1, lo: -30, hi: 30, fmt: sp, only: 'NFL' },
    { k: 'pmin', n: 'Expected minutes', get: (c) => c.r.pmin ?? null, step: 1, lo: 0, hi: 42, fmt: whole, only: 'NBA' },
    { k: 'str', n: 'Last game', o: [['s', 'Started'], ['b', 'Off the bench']], is: (c, v) => c.p.st != null && !!c.p.st === (v === 's'), only: 'NBA' },
    { k: 'usg', n: 'Usage', get: (c) => c.p.usg, step: 1, lo: 0, hi: 40, fmt: pc, only: 'NBA' },
    { k: 'tsh', n: 'Share of targets', get: (c) => c.p.usg, step: 1, lo: 0, hi: 40, fmt: pc, only: 'NFL' },
  ] },
  { n: 'Matchup', f: [
    { k: 'gr', n: 'Matchup score', tip: '100 is the friendliest matchup for this side', get: (c) => (c.r.gr ? (c.so ? 100 - c.r.gr.s : c.r.gr.s) : null), step: 5, lo: 0, hi: 100, fmt: whole },
    { k: 'dvp', n: 'Defense against this position', tip: '1 allows the least', get: (c) => c.r.d?.[0] ?? null, step: 1, lo: 1, fmt: ord, rank: true },
    { k: 'dn', n: 'Allowed against normal', tip: 'What this defense gives the position compared with what those players usually do', get: (c) => (c.r.d?.[1] == null ? null : 100 * c.r.d[1]), step: 1, lo: -30, hi: 30, fmt: sp },
    { k: 'fsp', n: 'Defense at their favorite spot', tip: 'Where the player shoots or is targeted most. 1 allows the least there.', get: (c) => c.r.sp?.[0]?.[2] ?? null, step: 1, lo: 1, fmt: ord, rank: true },
    { k: 'fit', n: 'Shot or target fit', tip: 'How well this defense suits where the player gets his chances', get: (c) => (c.r.gr?.fit == null ? null : c.so ? 100 - c.r.gr.fit : c.r.gr.fit), step: 5, lo: 0, hi: 100, fmt: whole },
  ] },
  { n: 'Game', f: [
    { k: 'loc', n: 'Venue', o: [['h', 'Home'], ['a', 'Away']], is: (c, v) => !!c.r.home === (v === 'h') },
    { k: 'fav', n: 'Role', o: [['f', 'Favorite'], ['u', 'Underdog']], is: (c, v) => { const s = mine(c.g, c.r.home); return !!s && (s < 0) === (v === 'f'); } },
    { k: 'spr', n: 'Size of the spread', tip: 'Small spreads are games expected to stay close', get: (c) => { const s = mine(c.g, c.r.home); return s == null ? null : Math.abs(s); }, step: 0.5, lo: 0, hi: 20, fmt: one },
    { k: 'tot', n: 'Game total', get: (c) => c.g?.odds?.close?.total ?? null, step: 0.5, fmt: one },
    { k: 'tmv', n: 'Game total since opening', o: [['up', 'Went up'], ['dn', 'Went down'], ['no', 'No move']], is: (c, v) => { const a = c.g?.odds?.open?.total, b = c.g?.odds?.close?.total; return a != null && b != null && (v === 'up' ? b > a : v === 'dn' ? b < a : a === b); } },
    { k: 'cf', n: 'Opponent', o: [['c', 'Same conference'], ['x', 'Other'], ['d', 'Division']], is: (c, v) => { const a = team(c.l, c.p.team), b = team(c.l, c.r.opp); return v === 'd' ? a.div === b.div : (a.conf === b.conf) === (v === 'c'); } },
    { k: 'imp', n: 'Team expected points', get: (c) => { const o = c.g?.odds?.close, s = mine(c.g, c.r.home); return o?.total == null || s == null ? null : (o.total - s) / 2; }, step: 0.5, fmt: one },
    { k: 'rest', n: 'Rest', o: [['0', 'Back-to-back'], ['1', '1 day'], ['2', '2+ days']], is: (c, v) => c.r.rest != null && (v === '2' ? c.r.rest >= 2 : c.r.rest === Number(v)), only: 'NBA' },
    { k: 'orest', n: 'Opponent rest', o: [['0', 'Back-to-back'], ['1', '1 day'], ['2', '2+ days']], is: (c, v) => c.r.orest != null && (v === '2' ? c.r.orest >= 2 : c.r.orest === Number(v)), only: 'NBA' },
    { k: 'soon', n: 'Starts within', nest: true, o: [['3', '3 hours'], ['12', '12 hours'], ['24', '24 hours']], is: (c, v) => c.g.start - Date.now() < Number(v) * 3600e3 },
  ] },
  { n: 'Injuries', f: [
    { k: 'inj', n: 'Player status', o: [['ok', 'Not on the report'], ['q', 'Listed']], is: (c, v) => !!c.p.inj === (v === 'q') },
    { k: 'miss', n: 'Regular teammates out', nest: true, tip: 'More shots or targets to go around', o: [['0', 'None'], ['1', '1 or more'], ['2', '2 or more']], is: (c, v) => (v === '0' ? c.r.miss === 0 : c.r.miss >= Number(v)) },
    { k: 'om', n: 'Regular opponents out', nest: true, o: [['0', 'None'], ['1', '1 or more'], ['2', '2 or more']], is: (c, v) => (v === '0' ? c.r.omiss === 0 : c.r.omiss >= Number(v)) },
  ] },
];
const SPOTS: Record<League, string[]> = { NBA: ['At the rim', 'Paint, not at the rim', 'Mid-range', 'Left corner 3', 'Right corner 3', 'Above the break 3'], NFL: ['Behind the line', 'Short throws', 'Medium throws', 'Deep throws'] };
/* The opponent's ranks. They come from their own feed, joined in as `t.rk`, in the order FOE lists them. */
const ranks = (l: League, n: string, gs: string[]): Group => ({ n, f: FOE[l].map((f, i) => ({ f, i })).filter((x) => gs.includes(x.f.g)).map(({ f, i }): Num => ({ k: `r.${f.k}`, n: f.n, tip: f.tip ?? '1 allows the least', get: (c) => c.t?.rk?.[i] || null, step: 1, lo: 1, hi: l === 'NBA' ? 30 : 32, fmt: (v) => `#${v}`, rank: true })) });
const build = (l: League): Group[] => { const g = BASE.map((x) => ({ n: x.n, f: x.f.filter((f) => !f.only || f.only === l) })), own: Group = { n: l === 'NBA' ? 'Shot profile' : 'Target profile', f: SPOTS[l].map((n, i): Num => ({ k: `z${i}`, n, tip: l === 'NBA' ? 'Share of the player\'s shots from there' : 'Share of the player\'s targets there', get: (c) => c.p.zs?.[i] ?? null, step: 5, lo: 0, hi: 100, fmt: pc })) };
  return [...g.slice(0, 4), ...(l === 'NBA' ? [ranks(l, 'Opponent ranks', ['Team defense']), ranks(l, 'Shot defense', ['Shooting zones', 'Shot types']), { n: 'Assist zones', f: [...ranks(l, '', ['Assist zones']).f, ...SPOTS.NBA.map((n, i): Num => ({ k: `as${i}`, n: `Their assists: ${n.toLowerCase()}`, tip: 'Share of the player\'s assists scored from there', get: (c) => c.p.as?.[i] ?? null, step: 5, lo: 0, hi: 100, fmt: pc }))] }] : [ranks(l, 'Opponent ranks', ['Team defense']), ranks(l, 'Pass defense', ['Passing']), ranks(l, 'Run defense', ['Rushing'])]), own, ...g.slice(4)]; };
export const GROUPS: Record<League, Group[]> = { NBA: build('NBA'), NFL: build('NFL') };
const mapOf = (l: League) => new Map(GROUPS[l].flatMap((g) => g.f).map((f) => [f.k, f])), ALL = { NBA: mapOf('NBA'), NFL: mapOf('NFL') }, isNum = (f: F): f is Num => 'get' in f, OLD: Record<string, string> = { td: 'r.def', pace: 'r.pace' };
export const count = ALL.NBA.size;
/** Filters live in the address bar as `l10:70~100!loc:h`. */
export const parse = (s: string, l: League) => new Map(s.split('!').filter(Boolean).map((x) => { const i = x.indexOf(':'); const k = x.slice(0, i); return [OLD[k] ?? k, x.slice(i + 1)] as [string, string]; }).filter(([k]) => ALL[l].has(k)));
export const write = (m: Map<string, string>) => [...m].filter(([, v]) => v && v !== '~').map(([k, v]) => `${k}:${v}`).join('!');
/** A number filter holds one range or several, as `81~88,89~`. Several come from tapping more than one choice. */
export const parts = (v: string) => v.split(',').filter((x) => x && x !== '~');
export const inside = (x: number, v: string) => { const a = parts(v); return !a.length || a.some((y) => { const [lo, hi] = ends(y); return (lo == null || x >= lo - 1e-6) && (hi == null || x <= hi + 1e-6); }); };
/** The outer edges of everything picked. */
const span = (v: string): [number | null, number | null] => { const a = parts(v).map(ends); return !a.length || a.some((x) => x[0] == null) ? (a.length ? [null, a.some((x) => x[1] == null) ? null : Math.max(...a.map((x) => x[1]!))] : [null, null]) : [Math.min(...a.map((x) => x[0]!)), a.some((x) => x[1] == null) ? null : Math.max(...a.map((x) => x[1]!))]; };
const ends = (v: string): [number | null, number | null] => { const [a, b] = v.split('~'); return [a === '' || a == null ? null : Number(a), b === '' || b == null ? null : Number(b)]; };
export function matcher(s: string, l: League): (c: Ctx) => boolean {
  const T = [...parse(s, l)].map(([k, v]) => { const f = ALL[l].get(k)!; if (!isNum(f)) { const a = v.split(','); return (c: Ctx) => a.some((y) => f.is(c, y)); } return (c: Ctx) => { const x = f.get(c); return x != null && inside(x, v); }; });
  return (c) => T.every((t) => t(c));
}
/** One tap each. `many` lets several be on at once; the others replace each other. */
export interface Quick { o: [string, string][]; many?: true }
const up = (f: (v: number) => string, ...n: number[]): Quick => ({ o: n.map((x) => [`${x}~`, `${f(x)}+`]) }), many = (...o: [string, string][]): Quick => ({ o, many: true });
/** The same letters as the badges on the board. Scores are whole numbers. */
export const GRADES: [string, string][] = LETTERS.map((n, i): [string, string] => [`${i ? CUTS[i - 1] : ''}~${i < CUTS.length ? CUTS[i] - 1 : ''}`, n]).reverse();
const beat: Quick = { o: [['0~', 'Clears it'], ['10~', 'By 10%+'], ['20~', 'By 20%+'], ['30~', 'By 30%+'], ['~0', 'Falls short']] }, share = up(pc, 10, 20, 30, 40), rates = { o: [['50~', '50%+'], ['60~', '60%+'], ['70~', '70%+'], ['80~', '80%+'], ['90~', '90%+'], ['100~', '100%']] } as Quick;
const QUICK: Record<string, Quick | ((l: League) => Quick)> = {
  ...Object.fromEntries(['l5', 'l10', 'l15', 'l20', 'l30', 'sz', 'ls', 'ven', 'h2h'].map((k) => [k, rates])), st: up(whole, 2, 3, 5, 8), hot: many(['10~', 'Heating up'], ['-10~10', 'About the same'], ['~-10', 'Cooling off']), edge: up(sp, 0, 5, 10, 20), ng: up(whole, 5, 10, 15, 20),
  pr: () => many(['~1.5', `${odds(-200)} or shorter`], ['1.5~1.84', `${odds(-200)} to ${odds(-120)}`], ['1.84~2', `${odds(-120)} to ${odds(100)}`], ['2~2.5', `${odds(100)} to ${odds(150)}`], ['2.5~', `${odds(150)} and up`]), need: many(['~45', 'Under 45%'], ['45~50', '45 to 50%'], ['50~55', '50 to 55%'], ['55~60', '55 to 60%'], ['60~', '60%+']), fair: up(pc, 45, 50, 55, 60, 70), ev: up(sp, -5, 0, 2, 5),
  avg: beat, med: beat, proj: beat, a5: beat, a10: beat, worst: { o: [['0~', 'Never missed'], ['-10~', 'Within 10%'], ['-25~', 'Within 25%'], ['-50~', 'Within 50%']] }, cv: many(['~25', 'Steady'], ['25~50', 'Normal'], ['50~', 'Up and down']),
  min: up(whole, 15, 20, 25, 30, 35), pmin: up(whole, 15, 20, 25, 30, 35), snp: up(whole, 20, 30, 40, 50, 60), mt: (l) => { const n = l === 'NBA' ? 2 : 5; return many([`${n}~`, 'Going up'], [`-${n}~${n}`, 'Steady'], [`~-${n}`, 'Going down']); }, usg: up(pc, 15, 20, 25, 30), tsh: up(pc, 10, 15, 20, 25),
  gr: { o: GRADES, many: true }, fit: { o: GRADES, many: true }, dn: many(['10~', 'Far more'], ['3~10', 'More'], ['-3~3', 'Normal'], ['-10~-3', 'Less'], ['~-10', 'Far less']),
  spr: many(['~3.5', 'Within 3.5'], ['4~7.5', '4 to 7.5'], ['8~11.5', '8 to 11.5'], ['12~', '12 or more']), ...Object.fromEntries([0, 1, 2, 3, 4, 5].flatMap((i) => [[`z${i}`, share], [`as${i}`, share]])),
};
export const tiers = (n: number): Quick => { const t = Math.round(n / 3); return { o: [['1~5', 'Top 5'], [`1~${t}`, `Top ${t}`], [`${t + 1}~${2 * t}`, 'Middle'], [`${2 * t + 1}~${n}`, `Bottom ${n - 2 * t}`], [`${n - 4}~${n}`, 'Bottom 5']] }; };
/** Low, middle and high thirds of what is there, for numbers that have no natural cut-offs. */
export function thirds(a: number[], step: number, fmt: (v: number) => string): Quick | null {
  if (a.length < 6) return null; const v = [...a].sort((x, y) => x - y), at = (q: number) => +(Math.round(v[Math.floor(q * (v.length - 1))] / step) * step).toFixed(2), p = at(1 / 3), r = at(2 / 3), grid = v.every((x) => Math.abs(x / step - Math.round(x / step)) < 1e-6), g = grid ? step : 0;
  return p < r && v[0] < v[v.length - 1] ? many([`~${p}`, `${fmt(p)} or less`], ...(p + g <= r - g || !g ? [[`${+(p + g).toFixed(2)}~${+(r - g).toFixed(2)}`, `${fmt(p + g)} to ${fmt(r - g)}`] as [string, string]] : []), [`${r}~`, `${fmt(r)}+`]) : null;
}
const quickOf = (f: Num, l: League, a: number[], hi: number): Quick | null => { const q = QUICK[f.k]; return q ? (typeof q === 'function' ? q(l) : q) : f.rank ? tiers(hi) : thirds(a, f.step, f.fmt); };
const words = (v: string, fmt: (v: number) => string, q?: Quick | null) => parts(v).map((y) => { const nm = q?.o.find((x) => x[0] === y)?.[1]; if (nm) return nm; const [a, b] = ends(y); return a != null && b != null ? `${fmt(a)} to ${fmt(b)}` : a != null ? `${fmt(a)} or more` : b != null ? `${fmt(b)} or less` : ''; }).join(', ');
export const say = (k: string, v: string, l: League) => { const f = ALL[l].get(k)!; if (!isNum(f)) return `${f.n}: ${v.split(',').map((y) => f.o.find((x) => x[0] === y)?.[1] ?? y).join(' or ')}`; const q = quickOf(f, l, [], l === 'NBA' ? 30 : 32), w = words(v, f.fmt, q); return `${f.n}${q?.o.some((x) => parts(v).includes(x[0])) ? ':' : ''} ${w}`; };

/** Tap choices for one filter, each with how many props or games it leaves. */
export function Choices({ q, v, on, n, label }: { q: Quick; v: string; on: (v: string) => void; n?: (x: string) => number; label: string }) {
  const a = v.split(',').filter((x) => x && x !== '~'), tap = (x: string) => on(a.includes(x) ? (q.many ? a.filter((y) => y !== x).join(',') : '~') || '~' : q.many ? [...a.filter((y) => q.o.some((z) => z[0] === y)), x].join(',') : x);
  return <div className="qck" role="group" aria-label={`${label}, choices`}>{q.o.map(([x, nm]) => { const c = n?.(x), is = a.includes(x); return <button key={x} className="chip xs" aria-pressed={is} disabled={c === 0 && !is} onClick={() => tap(x)}>{nm}{c != null && <small>{c}</small>}</button>; })}</div>;
}
/** Two handles over a histogram of what is actually on the board. */
export function Range({ label, tip, vals, lo, hi, step, v, on, fmt, q }: { label: string; tip?: string; vals: number[]; lo: number; hi: number; step: number; v: string; on: (v: string) => void; fmt: (v: number) => string; q?: Quick | null }) {
  const [a0, b0] = span(v), fit = (x: number) => Math.max(lo, Math.min(hi, x)), [d, set] = useState<[number, number]>([fit(a0 ?? lo), fit(b0 ?? hi)]), t = useRef(0), held = useRef<number | null>(null), off = useRef(0), box = useRef<HTMLDivElement>(null), [a, b] = d, [own, setOwn] = useState<string | null>(null);
  // While a handle is held, what the hand does wins over what the page last heard.
  useEffect(() => { if (held.current == null) { set([fit(a0 ?? lo), fit(b0 ?? hi)]); setOwn(null); } }, [v, lo, hi]);
  useEffect(() => () => clearTimeout(t.current), []);
  const text = (n: [number, number]) => `${n[0] <= lo ? '' : +n[0].toFixed(2)}~${n[1] >= hi ? '' : +n[1].toFixed(2)}`, put = (n: [number, number], wait = 140) => { set(n); setOwn(text(n)); clearTimeout(t.current); t.current = window.setTimeout(() => on(text(n)), wait); };
  /* The handle that stays put is the anchor, and the other may cross it. So two handles on the same spot can always be pulled apart, either way. */
  const to = (x: number, anchor: number, wait?: number) => put([Math.min(anchor, x), Math.max(anchor, x)], wait);
  const spot = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); return lo + ((e.clientX - r.left) / r.width) * (hi - lo); }, snap = (x: number) => fit(+(lo + Math.round((x - lo) / step) * step).toFixed(4));
  const down = (e: React.PointerEvent) => { if (e.button) return; e.preventDefault(); const x = spot(e), low = a === b ? x < a : Math.abs(x - a) < Math.abs(x - b), near = low ? a : b, r = box.current!.getBoundingClientRect(); held.current = low ? b : a; off.current = Math.abs(((x - near) / (hi - lo || 1)) * r.width) <= 12 ? near - x : 0; box.current!.setPointerCapture(e.pointerId); box.current!.querySelectorAll('input')[low ? 0 : 1].focus({ preventScroll: true }); if (!off.current) to(snap(x), held.current); };
  const up2 = () => { if (held.current == null) return; held.current = null; };
  const key = (mine: number, other: number) => (e: React.ChangeEvent<HTMLInputElement>) => { const x = Number(e.target.value); if (x !== mine) to(x, other); };
  const N = 28, now = own ?? v, H = useMemo(() => { const h = new Array(N).fill(0); for (const x of vals) h[Math.max(0, Math.min(N - 1, Math.floor(((x - lo) / (hi - lo || 1)) * N)))]++; return h; }, [vals, lo, hi]), mx = Math.max(1, ...H), at = (x: number) => ((x - lo) / (hi - lo || 1)) * 100, open = !parts(now).length;
  return <div className={`rng${open ? '' : ' on'}`}><div className="row sp"><span title={tip}>{label}</span><b>{open ? 'Any' : words(now, fmt, q)}</b></div>
    {q && <Choices q={q} label={label} v={now} on={(x) => { clearTimeout(t.current); setOwn(null); on(x); }} n={(x) => vals.filter((y) => inside(y, x)).length} />}
    <svg viewBox={`0 0 ${N} 10`} preserveAspectRatio="none" aria-hidden>{H.map((h, i) => { const x = lo + ((i + 0.5) / N) * (hi - lo), half = (hi - lo) / N / 2; return <rect key={i} x={i + 0.1} width=".8" y={10 - (h ? Math.max(0.6, 10 * Math.sqrt(h / mx)) : 0)} height="10" fill={parts(now).some((y) => { const [p, r] = ends(y); return x + half >= (p ?? lo) && x - half <= (r ?? hi); }) || open ? 'var(--c1)' : 'var(--sf3)'} opacity={open ? 0.55 : 1} />; })}</svg>
    <div className="trk" ref={box} onPointerDown={down} onPointerMove={(e) => { if (held.current != null) to(snap(spot(e) + off.current), held.current); }} onPointerUp={up2} onPointerCancel={up2} onLostPointerCapture={up2}><i style={{ left: `${at(a)}%`, right: `${100 - at(b)}%` }} /><input type="range" aria-label={`${label}, at least`} min={lo} max={hi} step={step} value={a} onChange={key(a, b)} /><input type="range" aria-label={`${label}, at most`} min={lo} max={hi} step={step} value={b} onChange={key(b, a)} /></div></div>;
}
type Vals = Map<string, { a: number[]; lo: number; hi: number; c?: Record<string, number> }>;
/** What is on the board for each number, so every slider starts at the real range. */
export const useVals = (l: League, side: Side, ctx: Ctx[], live = true): Vals => useMemo(() => new Map(!live ? [] : GROUPS[l].flatMap((g) => g.f).map((f) => { if (!isNum(f)) return [f.k, { a: [], lo: 0, hi: 0, c: Object.fromEntries(f.o.map(([x]) => [x, ctx.filter((c) => f.is(c, x)).length])) }]; const a = ctx.map((c) => f.get(c)).filter((x): x is number => x != null); return [f.k, { a, lo: f.lo ?? Math.floor(a.reduce((x, y) => Math.min(x, y), Infinity)), hi: f.hi ?? (f.rank ? (l === 'NBA' ? 30 : 32) : Math.ceil(a.reduce((x, y) => Math.max(x, y), -Infinity))) }]; })), [ctx, l, side, live]);
function Fields({ f, l, vals, v, on }: { f: F[]; l: League; vals: Vals; v: string; on: (v: string) => void }) {
  const m = parse(v, l), put = (k: string, x: string) => { const c = new Map(m); if (x && x !== '~') c.set(k, x); else c.delete(k); on(write(c)); };
  return <div className="fl">{f.map((x) => { const q = vals.get(x.k), mine = m.get(x.k) ?? ''; if (!isNum(x)) return <div key={x.k} className={`rng${mine ? ' on' : ''}`}><div className="row sp"><span title={x.tip}>{x.n}</span><b>{mine ? mine.split(',').map((y) => x.o.find((z) => z[0] === y)?.[1]).join(' or ') : 'Any'}</b></div><Choices q={{ o: x.o, many: x.nest ? undefined : true }} label={x.n} v={mine} on={(y) => put(x.k, y)} n={q?.c && ((y) => q.c![y])} /></div>; return q && q.a.length > 0 && q.hi > q.lo ? <Range key={x.k} label={x.n} tip={x.tip} vals={q.a} lo={q.lo} hi={q.hi} step={x.step} fmt={x.fmt} v={mine || '~'} q={quickOf(x, l, q.a, q.hi)} on={(y) => put(x.k, y)} /> : null; })}</div>;
}
const RankFrom = ({ l, v, on }: { l: League; v: string; on: (v: string) => void }) => <div className="rng rf"><span className="xs">Ranks from</span><Seg full label="Ranks from" v={v} on={on} o={(l === 'NBA' ? ['', '5', '10', '15'] : ['', '3', '5', '8']).map((w) => [w, w ? `L${w}` : 'Season'] as const)} /></div>;
interface Shared { l: League; vals: Vals; v: string; on: (v: string) => void; rw: string; setRw: (v: string) => void }
/** One button per group along the top of the table. */
export function FilterBar({ l, vals, v, on, rw, setRw, children }: Shared & { children?: ReactNode }) {
  const m = parse(v, l);
  return <div className="fbar" role="group" aria-label="Filter groups">{GROUPS[l].map((g) => { const used = g.f.filter((x) => m.has(x.k)).length; return <Pop key={g.n} on={used > 0} label={<>{g.n}{used > 0 && <span className="cnt">{used}</span>}</>}><div className="fpn">{g.f[0].k.startsWith('r.') && <RankFrom l={l} v={rw} on={setRw} />}<Fields f={g.f} l={l} vals={vals} v={v} on={on} /></div></Pop>; })}{children}</div>;
}
export function FilterDrawer({ l, vals, v, on, rw, setRw, n, close, extra }: Shared & { n: number; close: () => void; extra?: ReactNode }) {
  const m = parse(v, l), G = GROUPS[l], [shut, setShut] = useState<Set<string>>(() => new Set(G.filter((g, i) => i > 0 && !g.f.some((x) => m.has(x.k))).map((g) => g.n))), [find, setFind] = useState(''), k = find.trim().toLowerCase(), hits = k ? G.flatMap((g) => g.f.filter((x) => `${x.n} ${g.n} ${x.tip ?? ''}`.toLowerCase().includes(k))) : [];
  return <><div className="scrim clear" onClick={close} /><aside className="dr fdr" aria-label="Filters"><div className="row sp pad" style={{ borderBottom: '1px solid var(--ln)' }}><h2>Filters</h2><span className="row">{m.size > 0 && <button className="btn" onClick={() => on('')}><RotateCcw size={14} />Reset {m.size}</button>}<button className="ic" aria-label="Close filters" onClick={close}><X size={20} /></button></span></div>
    <div style={{ overflowY: 'auto', flex: 1 }}><div style={{ padding: '14px 18px 0' }}><label className="in row" style={{ gap: 8 }}><Search size={15} className="dim" /><input value={find} onChange={(e) => setFind(e.target.value)} placeholder={`Search ${ALL[l].size} filters`} aria-label="Search filters" style={{ border: 0, background: 'none', outline: 0, width: '100%' }} /></label></div>
      {k ? <div style={{ paddingTop: 16 }}>{hits.length ? <Fields f={hits} l={l} vals={vals} v={v} on={on} /> : <p className="dim sm" style={{ padding: '0 18px' }}>No filter by that name.</p>}</div> : <>{extra}{G.map((g) => { const used = g.f.filter((x) => m.has(x.k)).length, open = !shut.has(g.n); return <section key={g.n} className="fg"><button className="row sp" aria-expanded={open} onClick={() => setShut((s) => { const c = new Set(s); if (open) c.add(g.n); else c.delete(g.n); return c; })}><h3>{g.n}{used > 0 && <span className="cnt">{used}</span>}</h3><span className="row dim xs">{g.f.length}<ChevronDown size={16} style={{ transform: open ? 'rotate(180deg)' : undefined }} /></span></button>
        {open && <>{g.f[0].k.startsWith('r.') && <RankFrom l={l} v={rw} on={setRw} />}<Fields f={g.f} l={l} vals={vals} v={v} on={on} /></>}</section>; })}</>}</div>
    <div className="pad" style={{ borderTop: '1px solid var(--ln)' }}><button className="btn p" style={{ width: '100%', height: 44 }} onClick={close}>Show {n.toLocaleString()} {n === 1 ? 'prop' : 'props'}</button></div></aside></>;
}
/** The filters that are on, each with its own way off. */
export function Pills({ v, on, l }: { v: string; on: (v: string) => void; l: League }) {
  const m = parse(v, l); if (!m.size) return null;
  return <div className="pills">{[...m].map(([k, x]) => <button key={k} onClick={() => { const c = new Map(m); c.delete(k); on(write(c)); }} aria-label={`Remove filter ${say(k, x, l)}`}>{say(k, x, l)}<X size={13} /></button>)}</div>;
}
/** `rk` is one season's worth of opponent ranks, by team. */
export const ctxOf = (l: League, d: any, r: any, side: Side, gm: Map<string, any>, rk?: any): Ctx => ({ r, p: d.players[r.p], g: gm.get(r.g), t: { ...d.teams[r.opp], rk: rk?.[r.opp] }, side, so: side === 'over' ? 0 : 1, l });
/** The current season's ranks for a window of recent games (blank for the whole season). */
export const ranksNow = (foe: any, rw: string) => { const s = foe && Object.keys(foe.r).sort().at(-1); return s ? foe.r[s][rw || '0'] ?? foe.r[s]['0'] : null; };
