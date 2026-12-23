import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { League } from '../shared/markets.ts';
import { toDecimal } from '../shared/odds.ts';
import type { Bet, Leg } from '../shared/grade.ts';

/* ---------- preview build ---------- */
/** `npm run build:preview` makes a self-contained copy that reads a snapshot instead of the server. */
export const PREVIEW = import.meta.env.MODE === 'preview';
export let taken = 0; const snap = new Map<string, unknown>(), pics = new Map<string, string>(), packs = new Map<string, Promise<void>>();
const pack = (f: string) => { let p = packs.get(f); if (!p) { p = fetch(f).then((r) => r.json()).then((d) => { for (const [k, v] of Object.entries(d)) snap.set(k, v); }); packs.set(f, p); } return p; };
export async function loadPreview() { await Promise.all([pack('core.json'), fetch('pictures.json').then((r) => r.json()).then((d) => { for (const [k, v] of Object.entries<string>(d)) pics.set(k, URL.createObjectURL(new Blob([Uint8Array.from(atob(v), (c) => c.charCodeAt(0))], { type: 'image/webp' }))); })]); taken = snap.get('taken') as number; }
async function fromSnap(u: string) { const m = /^(player|shots|more)\/(NBA|NFL):\d*(\d)/.exec(u); if (m) await pack(`players-${m[2].toLowerCase()}-${m[3]}.json`); else if (!snap.has(u)) await pack('deep.json'); if (!snap.has(u)) throw new Error('This page is not part of the preview. The full site has it'); return snap.get(u); }

/* ---------- data ---------- */
let ver = 0; const subs = new Set<() => void>();
export const onVersion = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export let connected = false;
export function connect() {
  if (PREVIEW) return;
  const es = new EventSource('/api/stream');
  es.onopen = () => { connected = true; };
  es.onmessage = (e) => { const v = Number(e.data); if (v !== ver) { const first = !ver; ver = v; if (!first) for (const f of subs) f(); } };
  es.onerror = () => { connected = false; };
}
const cache = new Map<string, unknown>(), flying = new Map<string, Promise<unknown>>();
export function get<T>(u: string): Promise<T> {
  let p = flying.get(u);
  if (!p) { p = PREVIEW ? fromSnap(u) : fetch(`/api/${u}`).then(async (r) => { if (!r.ok) throw new Error(r.status === 404 ? 'Not found' : `The server answered ${r.status}`); const d = await r.json(); cache.set(u, d); if (cache.size > 60) cache.delete(cache.keys().next().value!); return d; }).finally(() => flying.delete(u)); flying.set(u, p); }
  return p as Promise<T>;
}
/** Shows the last known data at once, then refreshes it whenever the server has something new. */
export function useApi<T = any>(u: string | null): { d: T | null; err: string | null; retry: () => void } {
  const [s, set] = useState<{ u: string | null; d: T | null; err: string | null }>({ u, d: u ? (cache.get(u) as T) ?? null : null, err: null }), cur = useRef(u); cur.current = u;
  const load = useCallback(() => { if (!u) return; get<T>(u).then((d) => { if (cur.current === u) set({ u, d, err: null }); }, (e) => { if (cur.current === u) set((p) => ({ u, d: p.u === u ? p.d : null, err: (e as Error).message })); }); }, [u]);
  useEffect(() => { load(); return onVersion(load); }, [load]);
  return { d: s.u === u ? s.d : u ? (cache.get(u) as T) ?? null : null, err: s.u === u ? s.err : null, retry: load };
}

/* ---------- small persistent stores ---------- */
function store<T>(key: string, init: T) {
  let v = init; const f = new Set<() => void>();
  try { const x = localStorage.getItem(key); if (x) v = Array.isArray(init) ? JSON.parse(x) : { ...init, ...JSON.parse(x) }; } catch { /* private mode */ }
  const set = (n: T | ((p: T) => T)) => { v = typeof n === 'function' ? (n as (p: T) => T)(v) : n; try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* full or blocked */ } f.forEach((x) => x()); };
  addEventListener('storage', (e) => { if (e.key === key && e.newValue) { v = JSON.parse(e.newValue); f.forEach((x) => x()); } });
  return { get: () => v, set, use: () => useSyncExternalStore((c) => { f.add(c); return () => f.delete(c); }, () => v) };
}
export interface Settings { theme: 'auto' | 'light' | 'dark' | 'black'; odds: 'us' | 'dec'; unit: number; cur: string; win: number; league: League; closes: boolean; cb: boolean; strip: boolean; stack: boolean; hide: string; view: 'table' | 'cards'; v: number }
export const settings = store<Settings>('cl.settings2', { theme: 'dark', odds: 'us', unit: 10, cur: '$', win: 20, league: 'NBA', closes: true, cb: false, strip: true, stack: true, hide: '', view: 'table', v: 2 });
export const views = store<{ l: League; n: string; q: Record<string, string> }[]>('cl.views', []);
export const slip = store<Leg[]>('cl.slip', []);
export const bets = store<Bet[]>('cl.bets', []);
export const pins = store<string[]>('cl.pins', []);
export const ui = store<{ open: boolean }>('cl.ui', { open: false });
export const legKey = (l: Leg) => [l.g, l.kind, l.p ?? l.team ?? '', l.m ?? '', l.side, l.line].join('|');
export const toggleLeg = (l: Leg) => slip.set((s) => (s.some((x) => legKey(x) === legKey(l)) ? s.filter((x) => legKey(x) !== legKey(l)) : [...s.filter((x) => !(x.g === l.g && x.kind === l.kind && x.p === l.p && x.m === l.m && x.team === l.team && x.line === l.line)), l].slice(-15)));

/* ---------- static lookups ---------- */
export interface Team { league: League; abbr: string; city: string; nick: string; name: string; color: string; alt: string; logo: string; conf: string; div: string }
export interface Boot { ready: boolean; teams: Team[]; players: [string, string, string, string, string | 0][]; seasons: Record<League, number[]>; season: Record<League, number> }
export let boot: Boot = null!; const T = new Map<string, Team>();
export const setBoot = (b: Boot) => { boot = b; T.clear(); for (const t of b.teams) T.set(`${t.league}:${t.abbr}`, t); };
export const team = (l: League, a: string): Team => T.get(`${l}:${a}`) ?? { league: l, abbr: a, city: a, nick: a, name: a, color: '#555b60', alt: '#cccccc', logo: '', conf: '', div: '' };
export const face = (id: string, big = false) => PREVIEW ? pics.get(id) ?? 'data:,' : `https://a.espncdn.com/combiner/i?img=/i/headshots/${id.slice(0, 3).toLowerCase()}/players/full/${id.slice(4)}.png&w=${big ? '600&h=436' : '350&h=254'}`;
export const logo = (l: League, t: string, big = false) => PREVIEW ? pics.get(`${l}:${t}`) ?? 'data:,' : big ? team(l, t).logo : team(l, t).logo.replace(/^https:\/\/a\.espncdn\.com\/i\//, 'https://a.espncdn.com/combiner/i?img=/i/') + '&w=100&h=100';
export const seasonName = (l: League, s: number) => (l === 'NBA' ? `${s - 1}-${String(s).slice(2)}` : String(s));

/* ---------- colour ---------- */
const lum = (h: string) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
/** White or near-black, whichever reads better on the team colour. */
export const inkOn = (h: string) => (lum(h) > 0.32 ? '#111416' : '#ffffff');
export const field = (t: Team) => ({ '--tc': t.color, '--tk': inkOn(t.color), '--ta': t.alt }) as React.CSSProperties;

/* ---------- formatting ---------- */
export const odds = (a: number | null | undefined, f = settings.get().odds) => (a == null ? '–' : f === 'dec' ? toDecimal(a)!.toFixed(2) : a > 0 ? `+${a}` : `−${-a}`);
export const pct = (x: number | null | undefined, d = 0) => (x == null || !Number.isFinite(x) ? '–' : `${(100 * x).toFixed(d)}%`);
export const sgn = (x: number | null | undefined, d = 1) => { if (x == null) return '–'; const t = Math.abs(x).toFixed(d); return `${Number(t) === 0 ? '' : x > 0 ? '+' : '−'}${t}`; };
export const spct = (x: number | null | undefined, d = 1) => (x == null ? '–' : `${sgn(Number((100 * x).toFixed(d)) || 0, d)}%`);
export const num = (x: number | null | undefined, d = 1) => (x == null ? '–' : (Number.isInteger(x) ? String(x) : x.toFixed(d)).replace('-', '−'));
export const spread = (x: number | null | undefined) => (x == null ? '–' : x === 0 ? 'PK' : sgn(x, Number.isInteger(x) ? 0 : 1));
export const money = (x: number | null | undefined) => { if (x == null) return '–'; const { cur, unit } = settings.get(), v = x * unit; return `${v < 0 ? '−' : ''}${cur}${Math.abs(v).toLocaleString(undefined, { maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 })}`; };
export const ord = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;
export const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const day = (t: number, o: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }) => new Date(t).toLocaleDateString([], o);
export const when = (t: number) => { const d = new Date(t), n = new Date(), k = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(n).setHours(0, 0, 0, 0)) / 864e5); return `${k === 0 ? 'Today' : k === 1 ? 'Tomorrow' : k === -1 ? 'Yesterday' : day(t)}, ${time(t)}`; };
export const ago = (t: number | null) => { if (!t) return 'never'; const m = Math.round((Date.now() - t) / 60e3); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
export const last = (n: string) => { const p = n.split(' '); return p.length > 1 ? `${p[0][0]}. ${p.slice(1).join(' ')}` : n; };

/* ---------- router ---------- */
const nav = new Set<() => void>(); addEventListener('popstate', () => nav.forEach((f) => f()));
let mem = '/nba/props'; const loc = () => (PREVIEW ? mem : location.pathname + location.search);
export function go(to: string, replace = false) { if (to === loc()) return; if (PREVIEW) mem = to; else history[replace ? 'replaceState' : 'pushState'](null, '', to); nav.forEach((f) => f()); if (!replace) scrollTo(0, 0); }
export const usePath = () => useSyncExternalStore((c) => { nav.add(c); return () => nav.delete(c); }, loc);
/** Keeps a page's filters in the address bar, so any view can be bookmarked or shared. */
export function useQuery<T extends Record<string, string>>(def: T): [T, (p: Partial<T>) => void] {
  const path = usePath(), q = new URLSearchParams(path.split('?')[1] ?? ''), v = { ...def };
  for (const k of Object.keys(def)) if (q.has(k)) (v as any)[k] = q.get(k);
  return [v, (p) => { const [at, cur] = loc().split('?'), n = new URLSearchParams(cur ?? ''); for (const [k, x] of Object.entries(p)) if (x == null || x === def[k]) n.delete(k); else n.set(k, String(x)); const s = n.toString(); go(at + (s ? `?${s}` : ''), true); }];
}
export const useMedia = (q: string) => useSyncExternalStore((c) => { const m = matchMedia(q); m.addEventListener('change', c); return () => m.removeEventListener('change', c); }, () => matchMedia(q).matches);
export function useWidth(): [React.RefObject<HTMLDivElement | null>, number] { const r = useRef<HTMLDivElement>(null), [w, set] = useState(0); useEffect(() => { const o = new ResizeObserver((e) => set(Math.floor(e[0].contentRect.width))); if (r.current) o.observe(r.current); return () => o.disconnect(); }, []); return [r, w]; }
export const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
export const median = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const LN: Record<string, string> = { ppg: 'Points per game', opp: 'Points allowed per game', net: 'Net rating', efg: 'Effective FG%', oefg: 'Opponent effective FG%', tpm: 'Threes made', otpm: 'Threes allowed', otpp: 'Opponent 3P%', reb: 'Rebounds', oreba: 'Rebounds allowed', oast: 'Assists allowed', tov: 'Turnovers', otov: 'Turnovers forced', opaint: 'Paint points allowed', ofta: 'Free throws allowed', ypg: 'Yards per game', oypg: 'Yards allowed', epa: 'Expected points added', oepa: 'Expected points allowed', plays: 'Plays per game', pass: 'Passing yards', rush: 'Rushing yards', opass: 'Passing yards allowed', orush: 'Rushing yards allowed', oypc: 'Yards per carry allowed', sacks: 'Sacks', tk: 'Takeaways' };
export const longName = (c: { k: string; label: string; tip?: string }) => LN[c.k] ?? c.tip ?? c.label;
