import { Activity, ArrowLeft, ArrowLeftRight, BarChart3, Bandage, CalendarDays, Calculator, ChartSpline, FlaskConical, Layers, ChevronLeft, ChevronRight, CircleUser, House, ClipboardList, Flame, HeartPulse, Link2, ListChecks, Menu, Moon, Scale, ScatterChart, Search, Settings2, Shield, Sun, TableProperties, Timer, TrendingUp, UserCheck, Users, X, Pause, Play } from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import type { League } from '../shared/markets.ts';
import { AccountPage, FreeLeft, Gate, Members, SignIn } from './account.tsx';
import { Home } from './pages/home.tsx';
import { back, boot, connect, day, prev, startMe, useMe, get, go, loadPreview, PREVIEW, spread, taken, setBoot, settings, slip, team, time, ui, useApi, usePath, type Boot } from './lib.ts';
import { A, Face, Fail, gLink, Inj, Load, Logo, pLink, tip, TipLayer, tLink } from './ui.tsx';
import { Slip } from './slip.tsx';
import { Alts, Boost, Calc, Roles, Tester } from './pages/tools.tsx';
import { Games } from './pages/games.tsx';
import { GamePage } from './pages/game.tsx';
import { Props } from './pages/props.tsx';
import { Trends } from './pages/trends.tsx';
import { Odds } from './pages/odds.tsx';
import { PlayerPage } from './pages/player.tsx';
import { Defense, Injuries, Leaders, TeamPage, Teams } from './pages/teams.tsx';
import { Bets } from './pages/bets.tsx';
import { Lab } from './pages/lab.tsx';
import { Hat, Lights, Snow, useFestive } from './festive.tsx';
import { SettingsPage, Status } from './pages/status.tsx';
import { Combos, First, Sheet } from './pages/tonight.tsx';
import { Compare, Explore, Power, Refs } from './pages/research.tsx';

type Item = readonly [path: string, name: string, icon: typeof Activity];
const GROUPS: readonly (readonly [string, readonly Item[]])[] = [
  ['Today', [['', 'Games', CalendarDays], ['props', 'Props', TableProperties], ['sheet', 'Cheat sheet', ClipboardList], ['combos', 'Combos', Link2], ['trends', 'Trends', Flame], ['first', 'First to score', Timer], ['odds', 'Odds', ArrowLeftRight]]],
  ['Research', [['leaders', 'Players', Users], ['compare', 'Compare', Scale], ['explore', 'Explorer', ScatterChart], ['teams', 'Teams', BarChart3], ['power', 'Power ratings', TrendingUp], ['defense', 'Defense', Shield], ['refs', 'Officials', UserCheck], ['injuries', 'Injuries', HeartPulse]]],
  ['Tools', [['tester', 'Strategy tester', FlaskConical], ['alts', 'Alternate lines', Layers], ['roles', 'Role changes', ChartSpline], ['boost', 'Injury boost', Bandage], ['calc', 'Calculators', Calculator], ['model', 'What works', Activity]]],
  ['My bets', [['bets', 'My bets', ListChecks]]],
];
const NAV = GROUPS.flatMap((g) => [...g[1]]);
/** What Back says it goes to. */
function pageName(to: string) {
  const s = to.split('?')[0].split('/').filter(Boolean); if (!s.length) return 'Home';
  if (s[0] === 'player') return boot?.players.find((p) => p[0] === `${s[1].toUpperCase()}:${s[2]}`)?.[1] ?? 'Player';
  if (s[0] === 'team') return team(s[1].toUpperCase() as League, s[2]).nick; if (s[0] === 'game') return 'Matchup';
  const k = /^(nba|nfl)$/i.test(s[0]) ? s[1] ?? '' : s[0]; return NAV.find((n) => n[0] === k)?.[1] ?? ({ settings: 'Settings', status: 'Data status', signup: 'Sign up', login: 'Log in' } as Record<string, string>)[k] ?? 'last page';
}
export const lgPath = (l: League, p: string) => `/${l.toLowerCase()}${p ? `/${p}` : ''}`;

export function App() {
  const [ready, setReady] = useState(!!boot), [setup, setSetup] = useState(false), [err, setErr] = useState<string | null>(null), path = usePath(), st = settings.use(), S = slip.use(), U = ui.use(), [find, setFind] = useState(false), [menu, setMenu] = useState(false);
  const load = () => { setErr(null); (PREVIEW ? loadPreview() : Promise.resolve()).then(() => get<Boot>('boot')).then((b) => { if (!b.ready && !PREVIEW) { setSetup(true); return; } setBoot(b); setSetup(false); return startMe().then(() => { setReady(true); connect(); }); }, (e) => setErr((e as Error).message)); };
  useEffect(() => { if (!boot) load(); }, []);
  useEffect(() => { const f = (e: KeyboardEvent) => { const t = e.target as HTMLElement; if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(t.tagName))) { e.preventDefault(); setFind(true); } if (e.key === 'Escape') { setFind(false); setMenu(false); ui.set({ open: false }); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  useEffect(() => {
    const e = document.documentElement, m = matchMedia('(prefers-color-scheme:light)'), f = () => { if (st.theme === 'light' || (st.theme === 'auto' && m.matches)) e.dataset.theme = 'light'; else if (st.theme === 'black') e.dataset.theme = 'black'; else delete e.dataset.theme; };
    if (st.cb) e.dataset.cb = '1'; else delete e.dataset.cb; f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f);
  }, [st.theme, st.cb]);
  useEffect(() => { if (PREVIEW) scrollTo(0, 0); setFind(false); setMenu(false); tip(null); }, [path]);
  const seg = path.split('?')[0].split('/').filter(Boolean), sport = /^nfl$/i.test(seg[0] ?? '') || /^nfl$/i.test(seg[1] ?? '') ? 'NFL' : /^nba$/i.test(seg[0] ?? '') || /^nba$/i.test(seg[1] ?? '') ? 'NBA' : null, l: League = (sport as League) ?? st.league;
  useEffect(() => { if (sport && sport !== st.league) settings.set((s) => ({ ...s, league: sport as League })); }, [sport]);
  const page = !seg.length ? 'home' : seg[0].length === 3 && sport ? seg[1] ?? '' : seg[0], here = page === 'game' ? '' : page === 'player' ? 'props' : page === 'team' ? 'teams' : page;
  const group = GROUPS.find((g) => g[1].some((x) => x[0] === here)) ?? null, to = (k: string) => (k === 'bets' ? '/bets' : lgPath(l, k)), me = useMe(), from = prev(), fromName = from == null ? '' : pageName(from);
  const dark = st.theme === 'dark' || st.theme === 'black' || (st.theme === 'auto' && !matchMedia('(prefers-color-scheme:light)').matches);
  useEffect(() => { document.title = `${page === 'home' ? 'NBA and NFL props' : `${NAV.find((n) => n[0] === here)?.[1] ?? 'CourtLine'} · ${l}`} · CourtLine`; }, [here, l]);
  const flip = () => settings.set((s) => ({ ...s, theme: dark ? 'light' : 'dark' }));
  return <>
    <Snow /><header className="top"><Lights /><button className="ic back" disabled={!from} title={from ? `Back to ${fromName}` : 'Nothing to go back to yet'} aria-label={from ? `Back to ${fromName}` : 'Back'} onClick={() => back()}><ArrowLeft size={20} />{from && <span className="hide-m">{fromName}</span>}</button><A to="/" className="brand" aria-label="CourtLine home"><Mark /><span className="hide-m">CourtLine</span></A>
      <div className="lg" role="group" aria-label="League">{(['NBA', 'NFL'] as League[]).map((x) => <button key={x} aria-pressed={x === l} onClick={() => { settings.set((s) => ({ ...s, league: x })); const k = NAV.some((n) => n[0] === here) ? here : ''; go(page === 'home' ? '/' : k === 'bets' ? '/bets' : lgPath(x, k)); }}>{x}</button>)}</div>
      <nav className="main hide-m" aria-label="Main"><A to="/" aria-current={page === 'home' ? 'true' : undefined}>Home</A>{GROUPS.map((g) => <A key={g[0]} to={to(g[1][0][0])} aria-current={group === g ? 'true' : undefined}>{g[0]}</A>)}</nav>
      <div className="e"><button className="find" onClick={() => setFind(true)} aria-label="Search players and teams"><Search size={17} /><span>Search</span><kbd>/</kbd></button><button className="ic hide-m" title={dark ? 'Light theme' : 'Dark theme'} aria-label={dark ? 'Light theme' : 'Dark theme'} onClick={flip}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button><A to="/settings" className="ic hide-m" title="Settings" aria-label="Settings"><Settings2 size={18} /></A>{!PREVIEW && me.user && <A to="/settings" className="ic hide-m" title={me.user.name} aria-label="Your account"><CircleUser size={19} /></A>}<SignIn /><button className="slipb" onClick={() => ui.set({ open: !U.open })}>Slip{S.length > 0 && ` · ${S.length}`}</button><button className="ic hide-d" aria-label="Menu" onClick={() => setMenu(true)}><Menu size={20} /></button></div></header>
    {group && group[1].length > 1 && <nav className="sub hide-m" aria-label={group[0]}>{group[1].map(([k, n, I]) => <A key={k} to={to(k)} aria-current={here === k ? 'page' : undefined}><I size={16} strokeWidth={2} />{n}</A>)}</nav>}
    {ready && <Strip l={l} at={page === 'game' ? `${seg[1]?.toUpperCase()}:${seg[2]}` : ''} />}
    {ready && page !== 'home' && page !== 'signup' && page !== 'login' && <FreeLeft />}
    {PREVIEW && ready && <p className="snap">Preview of the real site, frozen at {new Date(taken).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. Scores and prices update by themselves once it is running.</p>}
    {!PREVIEW && ready && page !== 'status' && <Filling />}
    <main key={err ? 'e' : 'm'}>{err ? <Fail e={err} retry={load} /> : setup ? <Setup done={load} /> : !ready ? <Load h={180} n={3} /> : <Page page={page} seg={seg} l={l} />}</main>
    <footer className="foot"><span>CourtLine shows a dash when a number is missing. It never fills one in.</span><A className="u" to="/status">Data status</A><A className="u" to="/settings">Settings</A><span>For research only. If betting stops being fun, call 1-800-GAMBLER.</span></footer>
    <nav className="tabbar" aria-label="Main">{([['home', 'Home', House], ['', 'Games', CalendarDays], ['props', 'Props', TableProperties], ['bets', 'My bets', ListChecks]] as const).map(([k, n, I]) => <A key={k} to={k === 'home' ? '/' : k === 'bets' ? '/bets' : lgPath(l, k)} aria-current={here === k ? 'page' : undefined}><I size={20} />{n}</A>)}<button onClick={() => ui.set({ open: true })}><span className="bk" style={{ height: 20, minWidth: 26, fontSize: 13, background: S.length ? 'var(--btn)' : undefined, color: S.length ? 'var(--btnk)' : undefined }}>{S.length}</span>Slip</button></nav>
    {ready && U.open && <Slip />}
    <Gate />
    {ready && find && <Find close={() => setFind(false)} l={l} />}
    {menu && <><div className="scrim" onClick={() => setMenu(false)} /><div className="dr" style={{ width: 280, overflowY: 'auto' }}><div className="row sp pad"><h2>{l}</h2><button className="ic" aria-label="Close" onClick={() => setMenu(false)}><X size={20} /></button></div><nav className="sheetnav" aria-label="All pages">{GROUPS.map(([g, a]) => <Fragment key={g}><span className="gp">{g}</span>{a.map(([k, n, I]) => <A key={k} to={k === 'bets' ? '/bets' : lgPath(l, k)} aria-current={here === k ? 'page' : undefined}><I size={18} />{n}</A>)}</Fragment>)}<span className="gp">Site</span>{!PREVIEW && !me.user && <><A to="/signup"><CircleUser size={18} />Sign up</A><A to="/login"><CircleUser size={18} />Log in</A></>}<A to="/settings"><Settings2 size={18} />Settings</A><A to="/status"><Activity size={18} />Data status</A></nav><button className="pad b" style={{ padding: '12px 18px', borderTop: '1px solid var(--ln2)' }} onClick={flip}>{dark ? 'Light' : 'Dark'} theme</button></div></>}
    <TipLayer />
  </>;
}
interface Loading { active: boolean; ready: boolean; step: string; done: number; total: number }
/** Follows the server's download until `stop` says it is finished. */
function useLoading(ms: number, stop: (x: Loading) => boolean) {
  const [x, set] = useState<Loading | null>(null), [lost, setLost] = useState(false);
  useEffect(() => {
    let t = 0, off = false;
    const ask = async () => {
      let end = false;
      try { const r = await fetch('/api/loading'); if (!r.ok) throw new Error(String(r.status)); const d: Loading = await r.json(); if (off) return; set(d); setLost(false); end = stop(d); } catch { if (off) return; setLost(true); }
      if (!end) t = window.setTimeout(ask, ms);
    };
    ask(); return () => { off = true; clearTimeout(t); };
  }, []);
  return { x, lost };
}
const progress = (x: Loading) => (x.total ? `${x.step}: ${x.done.toLocaleString()} of ${x.total.toLocaleString()}` : x.step);
/** Shown on the very first start, before there is anything to put on a page. */
function Setup({ done }: { done: () => void }) {
  const { x, lost } = useLoading(1000, (d) => d.ready);
  useEffect(() => { if (x?.ready) done(); }, [x?.ready]);
  return <div className="card setup" role="status"><h1>Setting up CourtLine</h1>
    <p>This is the first start, so the site is downloading this season's games, rosters and today's prop prices. It opens by itself when they are in.</p>
    <progress max={x?.total || undefined} value={x?.total ? x.done : undefined} aria-label="Download progress" />
    <p className="dim">{lost ? 'The server stopped answering. Check that its window is still open.' : x?.step ? progress(x) : 'Starting'}</p></div>;
}
/** A strip on every page while older seasons are still coming in. */
function Filling() {
  const { x } = useLoading(4000, (d) => !d.active);
  return x?.active && x.total > 20 ? <p className="snap" role="status">Still downloading history, so some hit rates cover fewer games for now. {progress(x)}.</p> : null;
}
const Mark = () => <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden style={{ display: 'block', overflow: 'visible' }}><path d="M2 17h28" stroke="var(--ink)" strokeWidth="2.6" /><rect x="5" y="5" width="5.4" height="10" fill="var(--hit)" /><rect x="13.3" y="19" width="5.4" height="9" fill="var(--miss)" /><rect x="21.6" y="9" width="5.4" height="6" fill="var(--hit)" />{useFestive() && <Hat />}</svg>;
/** Live and coming games in one slim row that slides sideways. Tap one to open its matchup. */
function Strip({ l, at }: { l: League; at: string }) {
  const { d } = useApi<any[]>(`upcoming/${l}`), still = settings.use().still, box = useRef<HTMLDivElement>(null), row = useRef<HTMLDivElement>(null), one = useRef<HTMLDivElement>(null), [n, setN] = useState(3), m = useRef({ x: 0, push: 0, w: 1, hold: false, keys: false, down: null as null | number, from: 0, moved: false });
  /* Enough copies to fill any screen, plus one to slide in from the left and one for keyboard users stepping through. */
  useEffect(() => { const e = one.current, b = box.current; if (!e || !b) return; const f = () => { m.current.w = Math.max(1, e.offsetWidth); setN(Math.ceil(b.clientWidth / m.current.w) + 2); }; f(); const o = new ResizeObserver(f); o.observe(e); o.observe(b); return () => o.disconnect(); }, [d?.length]);
  useEffect(() => {
    if (!d?.length) return; let id = 0, last = performance.now(); const calm = matchMedia('(prefers-reduced-motion:reduce)');
    const tick = (now: number) => { const s = m.current, dt = Math.min(0.05, (now - last) / 1000); last = now; if (!s.hold && s.down == null && !still && !calm.matches) s.x += 34 * dt; if (s.push) { const go = s.push * Math.min(1, dt * 7); s.x += go; s.push -= go; if (Math.abs(s.push) < 0.5) s.push = 0; } if (!s.keys) s.x = ((s.x % s.w) + s.w) % s.w; if (row.current) row.current.style.transform = `translate3d(${(s.x - s.w).toFixed(2)}px,0,0)`; id = requestAnimationFrame(tick); };
    id = requestAnimationFrame(tick); return () => cancelAnimationFrame(id);
  }, [d?.length, still]);
  if (!d) return <div className="strip" />; if (!d.length) return null;
  const s = m.current, item = (g: any, copy: number) => { const fav = g.sp == null ? null : g.sp <= 0 ? 'home' : 'away', on = g.state === 'in'; return <A key={g.id} to={gLink(g.id)} draggable={false} tabIndex={copy === 1 ? undefined : -1} aria-current={at === g.id ? 'page' : undefined} title={`${team(l, g.away).name} at ${team(l, g.home).name}`} onClick={(e) => { if (s.moved) e.preventDefault(); }}>{(['away', 'home'] as const).map((k) => <span key={k} className="t"><Logo l={l} t={g[k]} s={18} /><b>{g[k]}</b>{on ? <b className="sc">{k === 'home' ? g.hs : g.as}</b> : fav === k && <i>{spread(-Math.abs(g.sp))}</i>}</span>)}<span className={`tm${on ? ' on' : ''}`}>{on ? g.detail : `${dayName(g.start)} ${time(g.start)}`}</span></A>; };
  return <div className="strip" onPointerEnter={(e) => { if (e.pointerType === 'mouse') s.hold = true; }} onPointerLeave={() => { s.hold = false; }} onFocus={(e) => { if (e.target.matches(':focus-visible')) s.hold = s.keys = true; }} onBlur={() => { s.hold = s.keys = false; }}><button className="ar" aria-label="Slide the games back" onClick={() => { s.push += 420; }}><ChevronLeft size={17} /></button>
    <nav ref={box} aria-label="Upcoming games" onScroll={(e) => { e.currentTarget.scrollLeft = 0; }} onWheel={(e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) s.x -= e.deltaX; }} onPointerDown={(e) => { s.down = e.clientX; s.from = s.x; s.moved = false; }} onPointerMove={(e) => { if (s.down == null) return; const k = e.clientX - s.down; if (Math.abs(k) > 6 && !s.moved) { s.moved = true; e.currentTarget.setPointerCapture(e.pointerId); } if (s.moved) s.x = s.from + k; }} onPointerUp={() => { s.down = null; setTimeout(() => { s.moved = false; }, 0); }} onPointerCancel={() => { s.down = null; s.moved = false; }}
      onFocusCapture={(e) => { const x = (e.target as HTMLElement).offsetLeft + (e.target as HTMLElement).offsetWidth / 2, b = box.current!; if (!(e.target as HTMLElement).matches(':focus-visible')) return; s.x = b.clientWidth / 2 - x + s.w; }}>
      <div className="run" ref={row}>{Array.from({ length: n }, (_, c) => <div key={c} className="cp" ref={c === 0 ? one : undefined} aria-hidden={c === 1 ? undefined : true}>{d.map((g) => item(g, c))}</div>)}</div></nav>
    <button className="ar" aria-label="Slide the games on" onClick={() => { s.push -= 420; }}><ChevronRight size={17} /></button><button className="ar pz" aria-label={still ? 'Let the games slide' : 'Stop the games sliding'} title={still ? 'Let the games slide' : 'Stop the games sliding'} onClick={() => settings.set((x) => ({ ...x, still: !x.still }))}>{still ? <Play size={14} /> : <Pause size={14} />}</button></div>;
}
const dayName = (t: number) => { const k = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5); return k === 0 ? 'Today' : k === 1 ? 'Tomorrow' : day(t, { weekday: 'short', day: 'numeric' }); };
function Page({ page, seg, l }: { page: string; seg: string[]; l: League }) {
  switch (page) {
    case 'home': return <Home l={l} />;
    case 'signup': case 'login': return <AccountPage kind={page} />;
    case '': return <Games l={l} />;
    case 'game': return <GamePage id={`${seg[1]?.toUpperCase()}:${seg[2]}`} />;
    case 'props': return <Props l={l} />;
    case 'player': return <PlayerPage id={`${seg[1]?.toUpperCase()}:${seg[2]}`} />;
    case 'trends': return <Trends key={l} l={l} />;
    case 'odds': return <Odds key={l} l={l} />;
    case 'leaders': return <Leaders key={l} l={l} />;
    case 'teams': return <Teams key={l} l={l} />;
    case 'team': return <TeamPage key={seg[2]} l={l} t={(seg[2] ?? '').toUpperCase()} />;
    case 'defense': return <Defense key={l} l={l} />;
    case 'sheet': return <Sheet key={l} l={l} />;
    case 'combos': return <Combos key={l} l={l} />;
    case 'first': return <First key={l} l={l} />;
    case 'compare': return <Compare key={l} l={l} />;
    case 'explore': return <Explore key={l} l={l} />;
    case 'power': return <Power key={l} l={l} />;
    case 'refs': return <Refs key={l} l={l} />;
    case 'injuries': return <Injuries l={l} />;
    case 'tester': return <Tester key={l} l={l} />;
    case 'alts': return <Alts key={l} l={l} />;
    case 'roles': return <Roles key={l} l={l} />;
    case 'boost': return <Boost key={l} l={l} />;
    case 'calc': return <Members><Calc /></Members>;
    case 'bets': return <Bets />;
    case 'model': return <Lab l={l} />;
    case 'status': return <Status />;
    case 'settings': return <SettingsPage />;
    default: return <div className="card empty"><h3>There is no page here</h3><p><A className="u" to={lgPath(l, '')}>Go to today's games</A></p></div>;
  }
}
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.'’-]/g, '');
function Find({ close, l }: { close: () => void; l: League }) {
  const [q, setQ] = useState(''), [i, setI] = useState(0), idx = useMemo(() => boot.players.map((p) => ({ p, f: fold(p[1]), l: p[0].slice(0, 3) as League })), []);
  const hits = useMemo(() => {
    const k = fold(q.trim()); if (!k) return [];
    const t = boot.teams.filter((x) => fold(x.name).includes(k) || x.abbr.toLowerCase() === k).sort((a, b) => Number(b.league === l) - Number(a.league === l)).slice(0, 3).map((x) => ({ to: tLink(x.league, x.abbr), k: `${x.league}${x.abbr}`, n: x.name, s: x.league, i: <Logo l={x.league} t={x.abbr} s={32} />, j: null as any }));
    const p = idx.map((x) => ({ x, s: x.f.startsWith(k) ? 0 : x.f.split(' ').some((w) => w.startsWith(k)) ? 1 : x.f.includes(k) ? 2 : 9 })).filter((x) => x.s < 9).sort((a, b) => a.s - b.s || Number(b.x.l === l) - Number(a.x.l === l)).slice(0, 8).map(({ x }) => ({ to: pLink(x.p[0]), k: x.p[0], n: x.p[1], s: `${x.l} · ${team(x.l, x.p[3]).nick} · ${x.p[2]}`, i: <Face id={x.p[0]} name={x.p[1]} s={32} />, j: x.p[4] ? { status: x.p[4] } : null }));
    return [...t, ...p];
  }, [q, l]);
  return <><div className="scrim" onClick={close} /><div className="pal" role="dialog" aria-label="Search"><input autoFocus placeholder="Search a player or team" aria-label="Search a player or team" value={q} onChange={(e) => { setQ(e.target.value); setI(0); }} onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(hits.length - 1, x + 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)); } if (e.key === 'Enter' && hits[i]) { go(hits[i].to); close(); } }} />
    <div className="ls">{hits.map((h, n) => <A key={h.k} to={h.to} aria-selected={n === i} onPointerMove={() => setI(n)} onClick={close}>{h.i}<span className="gr"><b>{h.n}</b><br /><span className="sm dim">{h.s}</span></span><Inj i={h.j} /></A>)}{q && !hits.length && <div className="empty">Nobody by that name is on a current roster.</div>}{!q && <div className="empty sm">Type a name. Use the arrow keys and Enter to open it.</div>}</div></div></>;
}
