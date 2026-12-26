import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { League } from '../shared/markets.ts';
import { toDecimal } from '../shared/odds.ts';
import type { Bet, Leg } from '../shared/grade.ts';

/* ---------- preview build ---------- */
/** `npm run build:preview` makes a self-contained copy that reads a snapshot instead of the server. */
export const PREVIEW = import.meta.env?.MODE === 'preview';
export let taken = 0; const snap = new Map<string, unknown>(), pics = new Map<string, string>(), packs = new Map<string, Promise<void>>();
const pack = (f: string) => { let p = packs.get(f); if (!p) { p = fetch(f).then((r) => r.json()).then((d) => { for (const [k, v] of Object.entries(d)) snap.set(k, v); }); packs.set(f, p); } return p; };
export async function loadPreview() { await Promise.all([pack('core.json'), fetch('pictures.json').then((r) => r.json()).then((d) => { for (const [k, v] of Object.entries<string>(d)) pics.set(k, URL.createObjectURL(new Blob([Uint8Array.from(atob(v), (c) => c.charCodeAt(0))], { type: 'image/webp' }))); })]); taken = snap.get('taken') as number; }
async function fromSnap(u: string) { const m = /^(player|shots|assists|more|fieldmap|playerwx)\/(NBA|NFL):\d*(\d)/.exec(u); if (m) await pack(`players-${m[2].toLowerCase()}-${m[3]}.json`); else if (!snap.has(u)) await pack('deep.json'); if (!snap.has(u)) throw new Error('This page is not part of the preview. The full site has it'); return snap.get(u); }

/* ---------- data ---------- */
let ver = 0; const subs = new Set<() => void>();
export const onVersion = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export let connected = false; let es: EventSource | null = null;
/** Opens the live connection. Called again after logging in or out, so the server knows who is on the site. */
export function connect() {
  if (PREVIEW) return;
  es?.close(); es = new EventSource('/api/stream');
  es.onopen = () => { connected = true; };
  es.onmessage = (e) => { const v = Number(e.data); if (v !== ver) { const first = !ver; ver = v; if (!first) for (const f of subs) f(); } };
  es.onerror = () => { connected = false; };
}
/** Errors that start with this mean the page needs an account. */
export const LOCK = 'locked:';
const COUNTED = /^(player|team|game)\//;
const cache = new Map<string, unknown>(), flying = new Map<string, Promise<unknown>>();
export function get<T>(u: string): Promise<T> {
  let p = flying.get(u);
  if (!p) { p = PREVIEW ? fromSnap(u) : fetch(`/api/${u}`).then(async (r) => { if (r.status === 401) { const x = await r.json().catch(() => null); cache.delete(u); throw new Error(`${LOCK}${x?.locked ?? 'page'}`); } if (!r.ok) throw new Error(r.status === 404 ? 'Not found' : `The server answered ${r.status}`); if (COUNTED.test(u)) refreshMe(); const d = await r.json(); cache.set(u, d); if (cache.size > 60) cache.delete(cache.keys().next().value!); return d; }).finally(() => flying.delete(u)); flying.set(u, p); }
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
  try { const x = key && localStorage.getItem(key); if (x) v = Array.isArray(init) ? JSON.parse(x) : { ...init, ...JSON.parse(x) }; } catch { /* private mode */ }
  const set = (n: T | ((p: T) => T)) => { v = typeof n === 'function' ? (n as (p: T) => T)(v) : n; if (key) try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* full or blocked */ } f.forEach((x) => x()); };
  addEventListener('storage', (e) => { if (e.key === key && e.newValue) { v = JSON.parse(e.newValue); f.forEach((x) => x()); } });
  return { get: () => v, set, on: (c: () => void) => { f.add(c); }, use: () => useSyncExternalStore((c) => { f.add(c); return () => f.delete(c); }, () => v) };
}
export interface Settings { /** Weather in Fahrenheit and miles, or Celsius and kilometres. */ deg?: 'f' | 'c'; theme: 'auto' | 'light' | 'dark' | 'black'; odds: 'us' | 'dec'; /** Bet by plain amount or by units. */ wager: 'money' | 'unit'; /** The last plain amount used. */ amt: number; unit: number; cur: string; win: number; league: League; closes: boolean; cb: boolean; strip: boolean; stack: boolean; hide: string; view: 'table' | 'cards'; /** Games strip stays put. */ still?: boolean; /** The Christmas touch in December. On unless turned off. */ xmas?: boolean; v: number }
const INR = /Kolkata|Calcutta/.test(Intl.DateTimeFormat().resolvedOptions().timeZone);
/** What a new visitor starts with. */
export const FRESH: Settings = { theme: 'dark', odds: 'us', wager: 'money', amt: INR ? 500 : 20, unit: INR ? 500 : 10, cur: INR ? '₹' : '$', win: 20, league: 'NBA', closes: true, cb: false, strip: true, stack: true, hide: '', view: 'table', v: 3 };
export const settings = store<Settings>('cl.settings2', FRESH);
// The first version always started in dollars. Move people in India who never changed that to rupees.
if (settings.get().v < 3) settings.set((s) => ({ ...s, v: 3, ...(INR && s.cur === '$' && s.unit === 10 ? { cur: '₹', unit: 500 } : {}) }));
export const views = store<{ l: League; n: string; q: Record<string, string> }[]>('cl.views', []);
export const slip = store<Leg[]>('cl.slip', []);
export const bets = store<Bet[]>('cl.bets', []);
export const pins = store<string[]>('cl.pins', []);
export const ui = store<{ open: boolean }>('cl.ui', { open: false });
export const legKey = (l: Leg) => [l.g, l.kind, l.p ?? l.team ?? '', l.m ?? '', l.side, l.line].join('|');
export const toggleLeg = (l: Leg) => slip.set((s) => (s.some((x) => legKey(x) === legKey(l)) ? s.filter((x) => legKey(x) !== legKey(l)) : [...s.filter((x) => !(x.g === l.g && x.kind === l.kind && x.p === l.p && x.m === l.m && x.team === l.team && x.line === l.line)), l].slice(-15)));
export const putLeg = (l: Leg) => slip.set((s) => [...s.filter((x) => !(x.g === l.g && x.kind === l.kind && x.p === l.p && x.m === l.m && x.team === l.team && x.line === l.line)), l].slice(-15));

/* ---------- account ---------- */
export interface User { id: number; name: string; email: string; /** Can open the admin area. */ admin: boolean; /** Has a password, not only Google or Apple. */ pw: boolean; via: string[] }
export interface Me { user: User | null; free: number; left: Record<'player' | 'team' | 'game', number>; ready: boolean; /** Milliseconds until free views start again. */ resets?: number }
/* The preview has no server, so nothing in it is locked. */
let who: Me = { user: PREVIEW ? { id: 0, name: '', email: '', admin: false, pw: true, via: [] } : null, free: 3, left: { player: 3, team: 3, game: 3 }, ready: PREVIEW }; const whoF = new Set<() => void>();
const setMe = (x: Partial<Me>) => { who = { ...who, ...x, ready: true }; whoF.forEach((f) => f()); };
export const useMe = () => useSyncExternalStore((c) => { whoF.add(c); return () => whoF.delete(c); }, () => who);
let dawn = 0;
export const refreshMe = async (force = false) => { if (PREVIEW || (who.user && !force)) return; try { const x = await (await fetch('/api/me')).json(); setMe(x); clearTimeout(dawn); if (x.resets) dawn = window.setTimeout(() => refreshMe(), x.resets + 2000); } catch { /* offline: keep what we knew */ } };
/** The sign-up popup: why it is open, and which form it shows. */
export const gate = store<{ why: string | null }>('', { why: null });
/** Things that hold for the whole site, plus the little counts on the Help and Admin buttons. */
export interface SiteInfo { free: number; signups: boolean; notice: { id: number; t: string; tone: 'info' | 'warn' } | null; via: string[]; link: { p: string; email: string } | null; replies: number; inbox: number }
export const site = store<SiteInfo>('', { free: 3, signups: true, notice: null, via: [], link: null, replies: 0, inbox: 0 });
export const refreshSite = async () => { if (PREVIEW) return; try { const r = await fetch('/api/site'); if (r.ok) site.set(await r.json()); } catch { /* offline: keep what we knew */ } };
onVersion(refreshSite);
/** Sends JSON and gives back the answer, or a sentence saying what went wrong. */
export async function send<T = any>(u: string, b: unknown = {}, method = 'POST'): Promise<{ d: T; error: null } | { d: null; error: string; field?: string }> {
  try { const r = await fetch(`/api/${u}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }), d = await r.json().catch(() => null); return r.ok ? { d, error: null } : { d: null, error: d?.error ?? 'Something went wrong', field: d?.field }; } catch { return { d: null, error: 'The server is not answering. Try again in a moment' }; }
}
/** Counts one page view. The server keeps totals only, not who looked at what. */
export const viewed = (p: string, id?: string) => { if (!PREVIEW) fetch('/api/view', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ p, id }) }).catch(() => {}); };
export const help = store<{ open: boolean }>('', { open: false });
const OWN = 'cl.owner', own = () => { try { return localStorage.getItem(OWN); } catch { return null; } }, setOwn = (x: string | null) => { try { if (x) localStorage.setItem(OWN, x); else localStorage.removeItem(OWN); } catch { /* blocked */ } };
let quiet = false, timer = 0;
const pushData = () => { if (quiet || PREVIEW || !who.user) return; clearTimeout(timer); timer = window.setTimeout(() => { fetch('/api/me/data', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bets: bets.get(), pins: pins.get(), views: views.get() }) }).catch(() => {}); }, 600); };
/** Brings the account's bets, pins and views into this browser. Anything tracked here before logging in is added to them. */
async function pull() {
  const u = who.user; if (!u || PREVIEW) return;
  try {
    const r = await fetch('/api/me/data'); if (!r.ok) return; const d = await r.json(), mine = own() === String(u.id), uniq = <T,>(a: T[], k: (x: T) => string) => [...new Map(a.map((x) => [k(x), x])).values()], has = Array.isArray(d.bets);
    quiet = true;
    if (has) { bets.set((b) => (mine ? d.bets : uniq([...d.bets, ...b], (x: Bet) => x.id).sort((x, y) => y.at - x.at))); pins.set((b) => (mine ? d.pins : [...new Set<string>([...d.pins, ...b])])); views.set((b) => (mine ? d.views : uniq([...d.views, ...b], (x) => `${x.l}${x.n}`))); }
    quiet = false; setOwn(String(u.id)); if (!has || !mine) pushData();
  } catch { quiet = false; }
}
/** Everything on screen was fetched as someone else, so forget it and ask again. */
const again = () => { cache.clear(); flying.clear(); for (const f of subs) f(); if (connected) connect(); };
export async function startMe() { if (PREVIEW) return; refreshSite(); bets.on(pushData); pins.on(pushData); views.on(pushData); await refreshMe(); await pull(); }
export async function sign(kind: 'signup' | 'login' | 'password' | 'delete', b: Record<string, string>): Promise<{ error: string; field?: string } | null> {
  let r: Response; try { r = await fetch(`/api/auth/${kind}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); } catch { return { error: 'The server is not answering. Try again in a moment' }; }
  const d = await r.json().catch(() => null); if (!r.ok) return { error: d?.error ?? 'Something went wrong', field: d?.field };
  if (d.user) { setMe({ user: d.user }); gate.set({ why: null }); await pull(); again(); }
  if (kind === 'password') await refreshMe(true);
  if (kind === 'delete') await leave(false);
  return null;
}
async function leave(ask = true, to = '/') { clearTimeout(timer); if (ask) { await fetch('/api/me/data', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bets: bets.get(), pins: pins.get(), views: views.get() }) }).catch(() => {}); await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {}); } setMe({ user: null }); quiet = true; bets.set([]); pins.set([]); views.set([]); slip.set([]); quiet = false; setOwn(null); await refreshMe(); again(); go(to); }
export const logout = (to = '/') => leave(true, to);

/* ---------- static lookups ---------- */
export interface Team { league: League; abbr: string; city: string; nick: string; name: string; color: string; alt: string; logo: string; conf: string; div: string }
export interface Boot { ready: boolean; teams: Team[]; players: [string, string, string, string, string | 0][]; seasons: Record<League, number[]>; season: Record<League, number> }
export let boot: Boot = null!; const T = new Map<string, Team>();
export const setBoot = (b: Boot) => { boot = b; T.clear(); for (const t of b.teams) T.set(`${t.league}:${t.abbr}`, t); };
export const team = (l: League, a: string): Team => T.get(`${l}:${a}`) ?? { league: l, abbr: a, city: a, nick: a, name: a, color: '#555b60', alt: '#cccccc', logo: '', conf: '', div: '' };
/** A stadium photo from our own server, which keeps a copy. */
export const stadiumPic = (venue: string, w: 500 | 1280) => (PREVIEW ? pics.get(`ARENA:${venue}`) ?? 'data:,' : `/api/photo/${encodeURIComponent(venue)}/${w}`);
export const face = (id: string, big = false) => PREVIEW ? pics.get(id) ?? 'data:,' : `https://a.espncdn.com/combiner/i?img=/i/headshots/${id.slice(0, 3).toLowerCase()}/players/full/${id.slice(4)}.png&w=${big ? '600&h=436' : '350&h=254'}`;
/** Teams whose usual logo is too dark to see on a dark page. ESPN keeps a light version of each. */
const DIM = new Set(['NBA:UTA', 'NBA:PHI', 'NFL:LAR', 'NFL:NYG', 'NFL:NYJ', 'NFL:DAL']);
export const isDark = () => { const { theme } = settings.get(); return theme === 'dark' || theme === 'black' || (theme === 'auto' && !matchMedia('(prefers-color-scheme:light)').matches); };
const logoUrl = (l: League, t: string) => { const u = team(l, t).logo; return DIM.has(`${l}:${t}`) && isDark() ? u.replace('/500/', '/500-dark/') : u; };
export const logo = (l: League, t: string, big = false) => PREVIEW ? (isDark() ? pics.get(`${l}:${t}:d`) : null) ?? pics.get(`${l}:${t}`) ?? 'data:,' : big ? logoUrl(l, t) : logoUrl(l, t).replace(/^https:\/\/a\.espncdn\.com\/i\//, 'https://a.espncdn.com/combiner/i?img=/i/') + '&w=100&h=100';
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
export const spread = (x: number | null | undefined) => (x == null ? '–' : x === 0 ? 'PK' : sgn(x, Number.isInteger(x) ? 0 : Math.abs(x * 10 - Math.round(x * 10)) < 1e-9 ? 1 : 2));
/** A plain amount in the chosen currency. */
export const cash = (v: number | null | undefined, plus = false) => { if (v == null) return '–'; const { cur } = settings.get(), a = Math.abs(v); return `${v < 0 ? '−' : plus && v > 0 ? '+' : ''}${cur}${a.toLocaleString(cur === '₹' ? 'en-IN' : undefined, { maximumFractionDigits: a < 100 && !Number.isInteger(a) ? 2 : 0, minimumFractionDigits: a < 100 && !Number.isInteger(a) ? 2 : 0 })}`; };
/** What a bet staked, in money. */
export const amtOf = (b: Bet) => b.amt ?? b.stake * settings.get().unit;
export const ord = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;
export const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** Today, Tomorrow, or the weekday and date, on the reader's own calendar. */
export const dayName = (t: number, long = false) => { const k = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5); return k === 0 ? 'Today' : k === 1 ? 'Tomorrow' : day(t, long ? undefined : { weekday: 'short', day: 'numeric' }); };
export const day = (t: number, o: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }) => new Date(t).toLocaleDateString([], o);
export const when = (t: number) => { const d = new Date(t), n = new Date(), k = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(n).setHours(0, 0, 0, 0)) / 864e5); return `${k === 0 ? 'Today' : k === 1 ? 'Tomorrow' : k === -1 ? 'Yesterday' : day(t)}, ${time(t)}`; };
/** Redraws once a minute, so that times written as "4 hours ago" stay true on an open page. */
export const useMinute = () => { const [, set] = useState(0); useEffect(() => { const i = setInterval(() => set((x) => x + 1), 60e3); return () => clearInterval(i); }, []); };
export const ago = (t: number | null) => { if (!t) return 'never'; const m = Math.round((Date.now() - t) / 60e3); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
export const last = (n: string) => { const p = n.split(' '); return p.length > 1 ? `${p[0][0]}. ${p.slice(1).join(' ')}` : n; };

/* ---------- router ---------- */
/* The pages opened in this tab, so Back can name the last one and return to the same scroll position. Filter changes replace the current entry. */
interface Stop { to: string; y: number }
const nav = new Set<() => void>(), loc = () => (PREVIEW ? mem : location.pathname + location.search);
let mem = '/', at = 0, trail: Stop[] = [];
if (!PREVIEW) {
  history.scrollRestoration = 'manual';
  try { trail = JSON.parse(sessionStorage.getItem('cl.trail') ?? '[]'); } catch { /* blocked */ }
  at = Number.isInteger(history.state?.i) && trail[history.state.i] ? history.state.i : 0;
  if (!trail.length || !Number.isInteger(history.state?.i)) { trail = []; at = 0; history.replaceState({ i: 0 }, ''); }
}
trail[at] = { to: loc(), y: trail[at]?.y ?? 0 };
const keep = () => { if (!PREVIEW) try { sessionStorage.setItem('cl.trail', JSON.stringify(trail)); } catch { /* blocked */ } };
const tell = () => nav.forEach((f) => f());
let hold = 0;
/** Pages fill in after a request, so keep trying until the page is tall enough or the reader scrolls. */
function restore(y: number) { clearInterval(hold); const end = Date.now() + 2500, f = () => { scrollTo(0, y); if (Math.abs(scrollY - y) < 3 || Date.now() > end) clearInterval(hold); }; hold = window.setInterval(f, 60); requestAnimationFrame(f); }
for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(e, () => clearInterval(hold), { passive: true });
addEventListener('pagehide', () => { if (trail[at]) trail[at].y = scrollY; keep(); });
if (!PREVIEW && trail[at].y) restore(trail[at].y);
let seenY = 0; addEventListener('scroll', () => { seenY = scrollY; }, { passive: true });
const land = (i: number) => { if (trail[at]) trail[at].y = seenY; at = i; const y = trail[at]?.y ?? 0; trail[at] = { to: loc(), y }; keep(); tell(); restore(y); };
addEventListener('popstate', (e) => land(Number.isInteger(e.state?.i) ? e.state.i : 0));
export function go(to: string, replace = false) {
  if (to === loc()) return;
  if (replace) trail[at] = { to, y: trail[at]?.y ?? 0 }; else { trail[at].y = scrollY; trail = [...trail.slice(0, at + 1), { to, y: 0 }]; at++; }
  if (PREVIEW) mem = to; else history[replace ? 'replaceState' : 'pushState']({ i: at }, '', to);
  keep(); clearInterval(hold); tell(); if (!replace) scrollTo(0, 0);
}
/** The page before this one, or null at the start. */
export const prev = () => (at > 0 ? trail[at - 1]?.to ?? null : null);
export function back(els = '/') { if (at > 0) { if (PREVIEW) { mem = trail[at - 1].to; const i = at - 1; land(i); } else history.back(); } else go(els); }
export const usePath = () => useSyncExternalStore((c) => { nav.add(c); return () => nav.delete(c); }, loc);
/** Keeps a page's filters in the address bar, so any view can be bookmarked or shared. */
export function useQuery<T extends Record<string, string>>(def: T): [T, (p: Partial<T>) => void] {
  const path = usePath(), q = new URLSearchParams(path.split('?')[1] ?? ''), v = { ...def };
  for (const k of Object.keys(def)) if (q.has(k)) (v as any)[k] = q.get(k);
  return [v, (p) => { const [at, cur] = loc().split('?'), n = new URLSearchParams(cur ?? ''); for (const [k, x] of Object.entries(p)) if (x == null || x === def[k]) n.delete(k); else n.set(k, String(x)); const s = n.toString(); go(at + (s ? `?${s}` : ''), true); }];
}
export const useMedia = (q: string) => useSyncExternalStore((c) => { const m = matchMedia(q); m.addEventListener('change', c); return () => m.removeEventListener('change', c); }, () => matchMedia(q).matches);
export function useWidth(): [React.RefObject<HTMLDivElement | null>, number] { const r = useRef<HTMLDivElement>(null), [w, set] = useState(0); useEffect(() => { const o = new ResizeObserver((e) => set(Math.floor(e[0].contentRect.width))); if (r.current) o.observe(r.current); return () => o.disconnect(); }, []); return [r, w]; }
/** The height a flexible box has been given, for charts that fill it. */
export function useHeight(): [React.RefObject<HTMLDivElement | null>, number] { const r = useRef<HTMLDivElement>(null), [h, set] = useState(0); useEffect(() => { const o = new ResizeObserver((e) => set(Math.floor(e[0].contentRect.height))); if (r.current) o.observe(r.current); return () => o.disconnect(); }, []); return [r, h]; }
export const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
export const median = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const LN: Record<string, string> = { ppg: 'Points per game', opp: 'Points allowed per game', net: 'Net rating', efg: 'Effective FG%', oefg: 'Opponent effective FG%', tpm: 'Threes made', otpm: 'Threes allowed', otpp: 'Opponent 3P%', reb: 'Rebounds', oreba: 'Rebounds allowed', oast: 'Assists allowed', tov: 'Turnovers', otov: 'Turnovers forced', opaint: 'Paint points allowed', ofta: 'Free throws allowed', ypg: 'Yards per game', oypg: 'Yards allowed', epa: 'Expected points added', oepa: 'Expected points allowed', plays: 'Plays per game', pass: 'Passing yards', rush: 'Rushing yards', opass: 'Passing yards allowed', orush: 'Rushing yards allowed', oypc: 'Yards per carry allowed', sacks: 'Sacks', tk: 'Takeaways' };
export const longName = (c: { k: string; label: string; tip?: string }) => LN[c.k] ?? c.tip ?? c.label;
