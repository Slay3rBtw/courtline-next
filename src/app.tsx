import { Activity, ArrowLeftRight, BarChart3, CalendarDays, ClipboardList, Flame, HeartPulse, Link2, ListChecks, Menu, Moon, PanelLeftClose, PanelLeftOpen, Scale, ScatterChart, Search, Settings2, Shield, Sun, TableProperties, Timer, TrendingUp, UserCheck, Users, X } from 'lucide-react';
import { Fragment, useEffect, useMemo, useState } from 'react';
import type { League } from '../shared/markets.ts';
import { boot, connect, get, go, loadPreview, PREVIEW, spread, taken, setBoot, settings, slip, team, time, ui, useApi, useMedia, usePath, type Boot } from './lib.ts';
import { A, Face, Fail, gLink, Inj, Load, Logo, pLink, tip, TipLayer, tLink } from './ui.tsx';
import { Slip } from './slip.tsx';
import { Games } from './pages/games.tsx';
import { GamePage } from './pages/game.tsx';
import { Props } from './pages/props.tsx';
import { Trends } from './pages/trends.tsx';
import { Odds } from './pages/odds.tsx';
import { PlayerPage } from './pages/player.tsx';
import { Defense, Injuries, Leaders, TeamPage, Teams } from './pages/teams.tsx';
import { Bets } from './pages/bets.tsx';
import { Lab } from './pages/lab.tsx';
import { SettingsPage, Status } from './pages/status.tsx';
import { Combos, First, Sheet } from './pages/tonight.tsx';
import { Compare, Explore, Power, Refs } from './pages/research.tsx';

type Item = readonly [path: string, name: string, icon: typeof Activity];
const GROUPS: readonly (readonly [string, readonly Item[]])[] = [
  ['Upcoming', [['', 'Games', CalendarDays], ['props', 'Props', TableProperties], ['sheet', 'Cheat sheet', ClipboardList], ['combos', 'Combos', Link2], ['trends', 'Trends', Flame], ['first', 'First to score', Timer], ['odds', 'Odds', ArrowLeftRight]]],
  ['Research', [['leaders', 'Players', Users], ['compare', 'Compare', Scale], ['explore', 'Explorer', ScatterChart], ['teams', 'Teams', BarChart3], ['power', 'Power ratings', TrendingUp], ['defense', 'Defense', Shield], ['refs', 'Officials', UserCheck], ['injuries', 'Injuries', HeartPulse]]],
  ['Yours', [['bets', 'My bets', ListChecks], ['model', 'What works', Activity]]],
];
const NAV = GROUPS.flatMap((g) => [...g[1]]);
export const lgPath = (l: League, p: string) => `/${l.toLowerCase()}${p ? `/${p}` : ''}`;

export function App() {
  const [ready, setReady] = useState(!!boot), [setup, setSetup] = useState(false), [err, setErr] = useState<string | null>(null), path = usePath(), st = settings.use(), S = slip.use(), U = ui.use(), [find, setFind] = useState(false), [menu, setMenu] = useState(false);
  const load = () => { setErr(null); (PREVIEW ? loadPreview() : Promise.resolve()).then(() => get<Boot>('boot')).then((b) => { if (!b.ready && !PREVIEW) { setSetup(true); return; } setBoot(b); setSetup(false); setReady(true); connect(); }, (e) => setErr((e as Error).message)); };
  useEffect(() => { if (!boot) load(); }, []);
  useEffect(() => { const f = (e: KeyboardEvent) => { const t = e.target as HTMLElement; if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(t.tagName))) { e.preventDefault(); setFind(true); } if (e.key === 'Escape') { setFind(false); setMenu(false); ui.set({ open: false }); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  useEffect(() => {
    const e = document.documentElement, m = matchMedia('(prefers-color-scheme:light)'), f = () => { if (st.theme === 'light' || (st.theme === 'auto' && m.matches)) e.dataset.theme = 'light'; else delete e.dataset.theme; };
    if (st.cb) e.dataset.cb = '1'; else delete e.dataset.cb; f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f);
  }, [st.theme, st.cb]);
  useEffect(() => { if (PREVIEW) scrollTo(0, 0); setFind(false); setMenu(false); tip(null); }, [path]);
  const seg = path.split('?')[0].split('/').filter(Boolean), sport = /^nfl$/i.test(seg[0] ?? '') || /^nfl$/i.test(seg[1] ?? '') ? 'NFL' : /^nba$/i.test(seg[0] ?? '') || /^nba$/i.test(seg[1] ?? '') ? 'NBA' : null, l: League = (sport as League) ?? st.league;
  useEffect(() => { if (sport && sport !== st.league) settings.set((s) => ({ ...s, league: sport as League })); }, [sport]);
  const page = seg[0]?.length === 3 && sport ? seg[1] ?? '' : seg[0] ?? '', here = page === 'game' ? '' : page === 'player' ? 'props' : page === 'team' ? 'teams' : page;
  const room = useMedia('(min-width:1241px)'), wide = st.rail && room;
  useEffect(() => { document.documentElement.dataset.rail = wide ? 'wide' : 'thin'; }, [wide]);
  const dark = st.theme === 'dark' || (st.theme === 'auto' && !matchMedia('(prefers-color-scheme:light)').matches);
  useEffect(() => { document.title = `${NAV.find((n) => n[0] === here)?.[1] ?? 'CourtLine'} · ${l} · CourtLine`; }, [here, l]);
  return <>
    <aside className="rail"><A to={lgPath(l, '')} className="mark" aria-label="CourtLine home"><Mark /><b>CourtLine</b></A>
      <nav aria-label="Main">{GROUPS.map(([g, a]) => <Fragment key={g}><span className="gp">{g}</span>{a.map(([k, n, I]) => <A key={k} to={k === 'bets' ? '/bets' : lgPath(l, k)} title={wide ? undefined : n} aria-label={n} aria-current={here === k ? 'page' : undefined}><I size={18} strokeWidth={1.9} /><span>{n}</span></A>)}</Fragment>)}</nav>
      <div className="end"><button title={dark ? 'Light theme' : 'Dark theme'} aria-label={dark ? 'Light theme' : 'Dark theme'} onClick={() => settings.set((s) => ({ ...s, theme: dark ? 'light' : 'dark' }))}>{dark ? <Sun size={18} /> : <Moon size={18} />}<span>{dark ? 'Light theme' : 'Dark theme'}</span></button><A to="/settings" title="Settings" aria-label="Settings" aria-current={page === 'settings' ? 'page' : undefined}><Settings2 size={18} /><span>Settings</span></A>{room && <button title={wide ? 'Shrink menu' : 'Widen menu'} aria-label={wide ? 'Shrink menu' : 'Widen menu'} onClick={() => settings.set((s) => ({ ...s, rail: !wide }))}>{wide ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}<span>Shrink menu</span></button>}</div></aside>
    <header className="top"><div className="l"><A to={lgPath(l, '')} className="hide-d" aria-label="CourtLine home"><Mark /></A>
      <div className="lg" role="group" aria-label="League">{(['NBA', 'NFL'] as League[]).map((x) => <button key={x} aria-pressed={x === l} onClick={() => { settings.set((s) => ({ ...s, league: x })); const k = NAV.some((n) => n[0] === here) ? here : ''; go(k === 'bets' ? '/bets' : lgPath(x, k)); }}>{x}</button>)}</div></div>
      {ready && <Ticker l={l} at={page === 'game' ? `${seg[1]?.toUpperCase()}:${seg[2]}` : ''} />}
      <div className="e"><button className="find" onClick={() => setFind(true)} aria-label="Search players and teams"><Search size={16} /><span>Search</span><kbd>/</kbd></button><button className="slipb" onClick={() => ui.set({ open: !U.open })}>Slip{S.length > 0 && ` · ${S.length}`}</button><button className="ic hide-d" aria-label="Menu" onClick={() => setMenu(true)}><Menu size={20} /></button></div></header>
    {PREVIEW && ready && <p className="snap">Preview of the real site, frozen at {new Date(taken).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. Scores and prices update by themselves once it is running.</p>}
    {!PREVIEW && ready && page !== 'status' && <Filling />}
    <main key={err ? 'e' : 'm'}>{err ? <Fail e={err} retry={load} /> : setup ? <Setup done={load} /> : !ready ? <Load h={180} n={3} /> : <Page page={page} seg={seg} l={l} />}</main>
    <footer className="foot"><span>CourtLine shows a dash when a number is missing. It never fills one in.</span><A className="u" to="/status">Data status</A><A className="u" to="/settings">Settings</A><span>For research only. If betting stops being fun, call 1-800-GAMBLER.</span></footer>
    <nav className="tabbar" aria-label="Main">{([['', 'Games', CalendarDays], ['props', 'Props', TableProperties], ['trends', 'Trends', Flame], ['bets', 'My bets', ListChecks]] as const).map(([k, n, I]) => <A key={k} to={k === 'bets' ? '/bets' : lgPath(l, k)} aria-current={here === k ? 'page' : undefined}><I size={20} />{n}</A>)}<button onClick={() => ui.set({ open: true })}><span className="bk" style={{ height: 20, minWidth: 26, fontSize: 13, background: S.length ? 'var(--btn)' : undefined, color: S.length ? 'var(--btnk)' : undefined }}>{S.length}</span>Slip</button></nav>
    {ready && U.open && <Slip />}
    {ready && find && <Find close={() => setFind(false)} l={l} />}
    {menu && <><div className="scrim" onClick={() => setMenu(false)} /><div className="dr" style={{ width: 280, overflowY: 'auto' }}><div className="row sp pad"><h2>{l}</h2><button className="ic" aria-label="Close" onClick={() => setMenu(false)}><X size={20} /></button></div><nav className="sheetnav" aria-label="All pages">{GROUPS.map(([g, a]) => <Fragment key={g}><span className="gp">{g}</span>{a.map(([k, n, I]) => <A key={k} to={k === 'bets' ? '/bets' : lgPath(l, k)} aria-current={here === k ? 'page' : undefined}><I size={18} />{n}</A>)}</Fragment>)}<span className="gp">Site</span><A to="/settings"><Settings2 size={18} />Settings</A><A to="/status"><Activity size={18} />Data status</A></nav><button className="pad b" style={{ padding: '12px 18px', borderTop: '1px solid var(--ln2)' }} onClick={() => settings.set((s) => ({ ...s, theme: dark ? 'light' : 'dark' }))}>{dark ? 'Light' : 'Dark'} theme</button></div></>}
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
const Mark = () => <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden style={{ display: 'block' }}><path d="M2 17h28" stroke="var(--ink)" strokeWidth="2.6" /><rect x="5" y="5" width="5.4" height="10" fill="var(--hit)" /><rect x="13.3" y="19" width="5.4" height="9" fill="var(--miss)" /><rect x="21.6" y="9" width="5.4" height="6" fill="var(--hit)" /></svg>;
/** Today's games along the top of every page: scores when live, the spread before that. */
function Ticker({ l, at }: { l: League; at: string }) {
  const { d } = useApi(`slate/${l}?d=`), a = [...(d?.games ?? [])].sort((x: any, y: any) => Number(y.state === 'in') - Number(x.state === 'in') || Number(x.state === 'post') - Number(y.state === 'post') || x.start - y.start);
  return <nav className="tick hide-m" aria-label="Today's games">{a.map((g: any) => { const c = g.odds?.close, S = (s: 'away' | 'home') => (g.state === 'pre' ? (c?.spread == null ? '' : s === 'home' ? (c.spread <= 0 ? spread(c.spread) : '') : c.spread > 0 ? spread(-c.spread) : '') : s === 'home' ? g.hs : g.as); return <A key={g.id} to={gLink(g.id)} style={at === g.id ? { background: 'var(--sf3)' } : undefined}><span className="st"><span className={`el ${g.state === 'in' ? 'on' : ''}`}>{g.state === 'pre' ? (l === 'NFL' ? `${new Date(g.start).toLocaleDateString([], { weekday: 'short' })} ${time(g.start)}` : time(g.start)) : g.detail}</span>{g.state === 'pre' && c?.total != null && <span>{c.total}</span>}</span>{(['away', 'home'] as const).map((s) => [<Logo key={s + 1} l={l} t={g[s]} s={15} />, <b key={s + 2}>{g[s]}</b>, <span key={s + 3} className={g.state === 'pre' ? 'mut' : 'b'}>{S(s)}</span>])}</A>; })}</nav>;
}
function Page({ page, seg, l }: { page: string; seg: string[]; l: League }) {
  switch (page) {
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
