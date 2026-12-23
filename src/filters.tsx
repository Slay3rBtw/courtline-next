/** Every filter for the props lists, described as data. The drawer, the pills and the matching all read from the same list. */
import { ChevronDown, RotateCcw, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { League } from '../shared/markets.ts';
import { implied, toAmerican, toDecimal } from '../shared/odds.ts';
import { odds, ord, sgn } from './lib.ts';
import { Seg } from './ui.tsx';

export type Side = 'over' | 'under';
interface Ctx { r: any; p: any; g: any; t: any; side: Side; so: 0 | 1; l: League }
interface Num { k: string; n: string; tip?: string; get: (c: Ctx) => number | null; step: number; fmt: (v: number) => string; lo?: number; hi?: number; only?: League }
interface Pick { k: string; n: string; tip?: string; o: [string, string][]; is: (c: Ctx, v: string) => boolean; only?: League }
type F = Num | Pick;
const rate = (h: any, so: number) => (h?.[2] ? (100 * h[so]) / h[2] : null), pc = (v: number) => `${Math.round(v)}%`, sp = (v: number) => `${sgn(v, 0)}%`, whole = (v: number) => String(Math.round(v)), one = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
const gap = (v: number | null, line: number, side: Side) => (v == null ? null : (((v - line) / Math.max(1, line)) * 100) * (side === 'over' ? 1 : -1));
const mine = (g: any, home: boolean) => { const s = g?.odds?.close?.spread; return s == null ? null : home ? s : -s || 0; };
const swing = (v: (number | null)[]) => { const a = v.filter((x): x is number => x != null); if (a.length < 6) return null; const m = a.reduce((x, y) => x + y, 0) / a.length; return m > 0 ? (100 * Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length)) / m : null; };
const move = (c: Ctx) => { const b = c.r.books.filter((x: any) => x.l0 != null); if (!b.length) return null; const d = b.reduce((a: number, x: any) => (Math.abs(x.l - x.l0) > Math.abs(a) ? x.l - x.l0 : a), 0); return c.side === 'over' ? d : -d; };

export const GROUPS: { n: string; f: F[] }[] = [
  { n: 'Hit rate', f: [
    { k: 'l5', n: 'Last 5 games', get: (c) => rate(c.r.l5, c.so), step: 10, lo: 0, hi: 100, fmt: pc },
    { k: 'l10', n: 'Last 10 games', get: (c) => rate(c.r.l10, c.so), step: 5, lo: 0, hi: 100, fmt: pc },
    { k: 'l20', n: 'Last 20 games', get: (c) => rate(c.r.l20, c.so), step: 5, lo: 0, hi: 100, fmt: pc },
    { k: 'sz', n: 'This season', get: (c) => rate(c.r.sz, c.so), step: 5, lo: 0, hi: 100, fmt: pc },
    { k: 'h2h', n: 'Against this opponent', get: (c) => rate(c.r.h2h, c.so), step: 5, lo: 0, hi: 100, fmt: pc },
    { k: 'st', n: 'Games in a row', tip: 'Current streak on this side of the line', get: (c) => (c.r.st == null ? null : Math.max(0, c.so ? -c.r.st : c.r.st)), step: 1, lo: 0, hi: 12, fmt: whole },
    { k: 'edge', n: 'Last 20 against the price', tip: 'Hit rate over the last 20, minus how often the price needs to win', get: (c) => { const a = rate(c.r.l20, c.so), b = implied(c.r[c.side]?.a ?? null); return a == null || b == null ? null : a - 100 * b; }, step: 5, lo: -50, hi: 50, fmt: sp },
    { k: 'ng', n: 'Games this season', tip: 'Skip players with a small sample', get: (c) => c.r.sz?.[2] ?? 0, step: 1, lo: 0, fmt: whole },
  ] },
  { n: 'Line and price', f: [
    { k: 'line', n: 'Line', get: (c) => c.r.line, step: 0.5, lo: 0, fmt: one },
    { k: 'pr', n: 'Best price', get: (c) => { const d = toDecimal(c.r[c.side]?.a ?? null); return d == null ? null : Math.min(5, d); }, step: 0.05, lo: 1.1, hi: 5, fmt: (v) => (v >= 5 ? `${odds(400)} and up` : odds(toAmerican(v))) },
    { k: 'ev', n: 'Value', tip: 'Expected return of the best price against the fair price. Most are below zero.', get: (c) => (c.r[c.side]?.ev == null ? null : Math.max(-20, Math.min(20, 100 * c.r[c.side].ev))), step: 1, lo: -20, hi: 20, fmt: sp },
    { k: 'mv', n: 'Line movement', o: [['with', 'Your way'], ['against', 'Against you'], ['none', 'No move']], is: (c, v) => { const m = move(c); return v === 'none' ? m === 0 : m != null && (v === 'with' ? m > 0 : m < 0); } },
    { k: 'dis', n: 'Books', o: [['split', 'Lines differ'], ['same', 'All agree']], is: (c, v) => c.r.books.length > 1 && (new Set(c.r.books.map((b: any) => b.l)).size > 1) === (v === 'split') },
    { k: 'nb', n: 'Priced by at least', o: [['2', '2 books'], ['3', '3 books']], is: (c, v) => c.r.books.length >= Number(v) },
  ] },
  { n: 'Averages and role', f: [
    { k: 'avg', n: 'Season average against the line', get: (c) => gap(c.r.avg, c.r.line, c.side), step: 5, lo: -60, hi: 60, fmt: sp },
    { k: 'med', n: 'Median against the line', get: (c) => gap(c.r.med, c.r.line, c.side), step: 5, lo: -60, hi: 60, fmt: sp },
    { k: 'proj', n: 'Projection against the line', tip: 'Closing lines have been more accurate than our projection', get: (c) => gap(c.r.proj, c.r.line, c.side), step: 5, lo: -60, hi: 60, fmt: sp },
    { k: 'cv', n: 'Game-to-game swing', tip: 'How much results jump around over the last 10. Lower is steadier.', get: (c) => swing(c.r.vals), step: 5, lo: 0, hi: 120, fmt: pc },
    { k: 'min', n: 'Minutes, last 10', get: (c) => c.p.mins, step: 1, lo: 0, hi: 42, fmt: whole, only: 'NBA' },
    { k: 'snp', n: 'Snaps, last 10', get: (c) => c.p.mins, step: 5, lo: 0, hi: 80, fmt: whole, only: 'NFL' },
    { k: 'usg', n: 'Usage', get: (c) => c.p.usg, step: 1, lo: 0, hi: 40, fmt: pc, only: 'NBA' },
    { k: 'tsh', n: 'Share of targets', get: (c) => c.p.usg, step: 1, lo: 0, hi: 40, fmt: pc, only: 'NFL' },
  ] },
  { n: 'Matchup', f: [
    { k: 'gr', n: 'Matchup score', tip: '100 is the friendliest matchup for this side', get: (c) => (c.r.gr ? (c.so ? 100 - c.r.gr.s : c.r.gr.s) : null), step: 5, lo: 0, hi: 100, fmt: whole },
    { k: 'dvp', n: 'Defense against this position', tip: '1 allows the least', get: (c) => c.r.d?.[0] ?? null, step: 1, lo: 1, fmt: ord },
    { k: 'dn', n: 'Allowed against normal', tip: 'What this defense gives the position compared with what those players usually do', get: (c) => (c.r.d?.[1] == null ? null : 100 * c.r.d[1]), step: 1, lo: -30, hi: 30, fmt: sp },
    { k: 'td', n: 'Team defense rank', get: (c) => c.t?.def ?? null, step: 1, lo: 1, fmt: ord },
    { k: 'pace', n: 'Opponent pace rank', tip: '1 is the fastest', get: (c) => c.t?.pace ?? null, step: 1, lo: 1, fmt: ord },
    { k: 'fit', n: 'Shot or target fit', tip: 'How well this defense suits where the player gets his chances', get: (c) => (c.r.gr?.fit == null ? null : c.so ? 100 - c.r.gr.fit : c.r.gr.fit), step: 5, lo: 0, hi: 100, fmt: whole },
  ] },
  { n: 'Game', f: [
    { k: 'loc', n: 'Venue', o: [['h', 'Home'], ['a', 'Away']], is: (c, v) => !!c.r.home === (v === 'h') },
    { k: 'fav', n: 'Role', o: [['f', 'Favorite'], ['u', 'Underdog']], is: (c, v) => { const s = mine(c.g, c.r.home); return !!s && (s < 0) === (v === 'f'); } },
    { k: 'spr', n: 'Size of the spread', tip: 'Small spreads are games expected to stay close', get: (c) => { const s = mine(c.g, c.r.home); return s == null ? null : Math.abs(s); }, step: 0.5, lo: 0, hi: 20, fmt: one },
    { k: 'tot', n: 'Game total', get: (c) => c.g?.odds?.close?.total ?? null, step: 0.5, fmt: one },
    { k: 'imp', n: 'Team expected points', get: (c) => { const o = c.g?.odds?.close, s = mine(c.g, c.r.home); return o?.total == null || s == null ? null : (o.total - s) / 2; }, step: 0.5, fmt: one },
    { k: 'rest', n: 'Rest', o: [['0', 'Back-to-back'], ['1', '1 day'], ['2', '2+ days']], is: (c, v) => c.r.rest != null && (v === '2' ? c.r.rest >= 2 : c.r.rest === Number(v)), only: 'NBA' },
    { k: 'orest', n: 'Opponent rest', o: [['0', 'Back-to-back'], ['1', '1 day'], ['2', '2+ days']], is: (c, v) => c.r.orest != null && (v === '2' ? c.r.orest >= 2 : c.r.orest === Number(v)), only: 'NBA' },
    { k: 'soon', n: 'Starts within', o: [['3', '3 hours'], ['12', '12 hours'], ['24', '24 hours']], is: (c, v) => c.g.start - Date.now() < Number(v) * 3600e3 },
  ] },
  { n: 'Injuries', f: [
    { k: 'inj', n: 'Player status', o: [['ok', 'Not on the report'], ['q', 'Listed']], is: (c, v) => !!c.p.inj === (v === 'q') },
    { k: 'miss', n: 'Regular teammates out', tip: 'More shots or targets to go around', o: [['0', 'None'], ['1', '1 or more'], ['2', '2 or more']], is: (c, v) => (v === '0' ? c.r.miss === 0 : c.r.miss >= Number(v)) },
    { k: 'om', n: 'Regular opponents out', o: [['0', 'None'], ['1', '1 or more'], ['2', '2 or more']], is: (c, v) => (v === '0' ? c.r.omiss === 0 : c.r.omiss >= Number(v)) },
  ] },
];
const ALL = new Map(GROUPS.flatMap((g) => g.f).map((f) => [f.k, f])), isNum = (f: F): f is Num => 'get' in f;
export const count = GROUPS.reduce((a, g) => a + g.f.length, 0);
/** Filters live in the address bar as `l10:70~100!loc:h`. */
export const parse = (s: string) => new Map(s.split('!').filter(Boolean).map((x) => { const i = x.indexOf(':'); return [x.slice(0, i), x.slice(i + 1)] as [string, string]; }).filter(([k]) => ALL.has(k)));
export const write = (m: Map<string, string>) => [...m].filter(([, v]) => v && v !== '~').map(([k, v]) => `${k}:${v}`).join('!');
const ends = (v: string): [number | null, number | null] => { const [a, b] = v.split('~'); return [a === '' || a == null ? null : Number(a), b === '' || b == null ? null : Number(b)]; };
export function matcher(s: string, l: League): (c: Ctx) => boolean {
  const T = [...parse(s)].map(([k, v]) => { const f = ALL.get(k)!; if (f.only && f.only !== l) return () => true; if (!isNum(f)) return (c: Ctx) => f.is(c, v); const [a, b] = ends(v); return (c: Ctx) => { const x = f.get(c); return x != null && (a == null || x >= a - 1e-6) && (b == null || x <= b + 1e-6); }; });
  return (c) => T.every((t) => t(c));
}
export const say = (k: string, v: string) => { const f = ALL.get(k)!; if (!isNum(f)) return `${f.n}: ${f.o.find((x) => x[0] === v)?.[1] ?? v}`; const [a, b] = ends(v); return `${f.n} ${a != null && b != null ? `${f.fmt(a)} to ${f.fmt(b)}` : a != null ? `${f.fmt(a)} or more` : b != null ? `${f.fmt(b)} or less` : ''}`; };

/** Two handles over a histogram of what is actually on the board. */
export function Range({ label, tip, vals, lo, hi, step, v, on, fmt }: { label: string; tip?: string; vals: number[]; lo: number; hi: number; step: number; v: string; on: (v: string) => void; fmt: (v: number) => string }) {
  const [a0, b0] = ends(v), [d, set] = useState<[number, number]>([a0 ?? lo, b0 ?? hi]), t = useRef(0), [a, b] = d;
  useEffect(() => { set([a0 ?? lo, b0 ?? hi]); }, [v, lo, hi]);
  useEffect(() => () => clearTimeout(t.current), []);
  const put = (n: [number, number]) => { set(n); clearTimeout(t.current); t.current = window.setTimeout(() => on(`${n[0] <= lo ? '' : +n[0].toFixed(2)}~${n[1] >= hi ? '' : +n[1].toFixed(2)}`), 140); };
  const N = 28, H = useMemo(() => { const h = new Array(N).fill(0); for (const x of vals) h[Math.max(0, Math.min(N - 1, Math.floor(((x - lo) / (hi - lo || 1)) * N)))]++; return h; }, [vals, lo, hi]), mx = Math.max(1, ...H), at = (x: number) => ((x - lo) / (hi - lo || 1)) * 100, open = a <= lo && b >= hi;
  return <div className={`rng${open ? '' : ' on'}`}><div className="row sp"><span title={tip}>{label}</span><b>{open ? 'Any' : a > lo && b < hi ? `${fmt(a)} to ${fmt(b)}` : a > lo ? `${fmt(a)} or more` : `${fmt(b)} or less`}</b></div>
    <svg viewBox={`0 0 ${N} 10`} preserveAspectRatio="none" aria-hidden>{H.map((h, i) => { const x = lo + ((i + 0.5) / N) * (hi - lo); return <rect key={i} x={i + 0.1} width=".8" y={10 - (h ? Math.max(0.6, 10 * Math.sqrt(h / mx)) : 0)} height="10" fill={x >= a - 1e-9 && x <= b + 1e-9 ? 'var(--c1)' : 'var(--sf3)'} opacity={open ? 0.55 : 1} />; })}</svg>
    <div className="trk"><i style={{ left: `${at(a)}%`, right: `${100 - at(b)}%` }} /><input type="range" aria-label={`${label}, at least`} min={lo} max={hi} step={step} value={a} onChange={(e) => put([Math.min(Number(e.target.value), b), b])} style={{ zIndex: a > (lo + hi) / 2 ? 2 : 1 }} /><input type="range" aria-label={`${label}, at most`} min={lo} max={hi} step={step} value={b} onChange={(e) => put([a, Math.max(Number(e.target.value), a)])} /></div></div>;
}
export function FilterDrawer({ l, side, ctx, v, on, n, close, extra }: { l: League; side: Side; ctx: Ctx[]; v: string; on: (v: string) => void; n: number; close: () => void; extra?: ReactNode }) {
  const m = parse(v), [shut, setShut] = useState<Set<string>>(new Set()), put = (k: string, x: string) => { const c = new Map(m); if (x && x !== '~') c.set(k, x); else c.delete(k); on(write(c)); };
  const V = useMemo(() => new Map(GROUPS.flatMap((g) => g.f).filter((f): f is Num => isNum(f) && (!f.only || f.only === l)).map((f) => { const a = ctx.map((c) => f.get(c)).filter((x): x is number => x != null); return [f.k, { a, lo: f.lo ?? Math.floor(a.reduce((x, y) => Math.min(x, y), Infinity)), hi: f.hi ?? Math.ceil(a.reduce((x, y) => Math.max(x, y), -Infinity)) }]; })), [ctx, l, side]);
  return <><div className="scrim clear" onClick={close} /><aside className="dr fdr" aria-label="Filters"><div className="row sp pad" style={{ borderBottom: '1px solid var(--ln)' }}><h2>Filters</h2><span className="row">{m.size > 0 && <button className="btn" onClick={() => on('')}><RotateCcw size={14} />Reset {m.size}</button>}<button className="ic" aria-label="Close filters" onClick={close}><X size={20} /></button></span></div>
    <div style={{ overflowY: 'auto', flex: 1 }}>{extra}{GROUPS.map((g) => { const f = g.f.filter((x) => !x.only || x.only === l), used = f.filter((x) => m.has(x.k)).length, open = !shut.has(g.n); return <section key={g.n} className="fg"><button className="row sp" aria-expanded={open} onClick={() => setShut((s) => { const c = new Set(s); if (open) c.add(g.n); else c.delete(g.n); return c; })}><h3>{g.n}{used > 0 && <span className="cnt">{used}</span>}</h3><ChevronDown size={16} style={{ transform: open ? 'rotate(180deg)' : undefined }} /></button>
      {open && <div className="fl">{f.map((x) => { if (!isNum(x)) return <div key={x.k} className="rng"><div className="row sp" style={{ marginBottom: 6 }}><span title={x.tip}>{x.n}</span></div><Seg full label={x.n} v={m.get(x.k) ?? ''} on={(y) => put(x.k, y)} o={[['', 'Any'], ...x.o]} /></div>; const q = V.get(x.k)!; return q.a.length > 0 && q.hi > q.lo ? <Range key={x.k} label={x.n} tip={x.tip} vals={q.a} lo={q.lo} hi={q.hi} step={x.step} fmt={x.fmt} v={m.get(x.k) ?? '~'} on={(y) => put(x.k, y)} /> : null; })}</div>}</section>; })}</div>
    <div className="pad" style={{ borderTop: '1px solid var(--ln)' }}><button className="btn p" style={{ width: '100%', height: 44 }} onClick={close}>Show {n.toLocaleString()} {n === 1 ? 'prop' : 'props'}</button></div></aside></>;
}
/** The filters that are on, each with its own way off. */
export function Pills({ v, on }: { v: string; on: (v: string) => void }) {
  const m = parse(v); if (!m.size) return null;
  return <div className="pills">{[...m].map(([k, x]) => <button key={k} onClick={() => { const c = new Map(m); c.delete(k); on(write(c)); }} aria-label={`Remove filter ${say(k, x)}`}>{say(k, x)}<X size={13} /></button>)}</div>;
}
export const ctxOf = (l: League, d: any, r: any, side: Side, gm: Map<string, any>): Ctx => ({ r, p: d.players[r.p], g: gm.get(r.g), t: d.teams[r.opp], side, so: side === 'over' ? 0 : 1, l });
