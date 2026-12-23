import { Activity, BarChart3, CalendarDays, ListChecks, Menu, Moon, Search, Settings2, Sun, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { League } from '../shared/markets.ts';
import { boot, connect, get, go, loadPreview, PREVIEW, taken, setBoot, settings, slip, team, ui, usePath, type Boot } from './lib.ts';
import { A, Face, Fail, Inj, Load, Logo, pLink, tip, TipLayer, tLink } from './ui.tsx';
import { Slip } from './slip.tsx';
import { Games } from './pages/games.tsx';
import { GamePage } from './pages/game.tsx';
import { Props } from './pages/props.tsx';
import { PlayerPage } from './pages/player.tsx';
import { Defense, Injuries, Leaders, TeamPage, Teams } from './pages/teams.tsx';
import { Bets } from './pages/bets.tsx';
import { Lab } from './pages/lab.tsx';
import { SettingsPage, Status } from './pages/status.tsx';

const NAV: [string, string][] = [['', 'Games'], ['props', 'Props'], ['leaders', 'Players'], ['teams', 'Teams'], ['defense', 'Defense'], ['injuries', 'Injuries'], ['bets', 'My bets'], ['model', 'What works']];
export const lgPath = (l: League, p: string) => `/${l.toLowerCase()}${p ? `/${p}` : ''}`;

export function App() {
  const [ready, setReady] = useState(!!boot), [err, setErr] = useState<string | null>(null), path = usePath(), st = settings.use(), S = slip.use(), U = ui.use(), [find, setFind] = useState(false), [menu, setMenu] = useState(false);
  const load = () => { setErr(null); (PREVIEW ? loadPreview() : Promise.resolve()).then(() => get<Boot>('boot')).then((b) => { setBoot(b); setReady(true); connect(); }, (e) => setErr((e as Error).message)); };
  useEffect(() => { if (!boot) load(); }, []);
  useEffect(() => { const f = (e: KeyboardEvent) => { const t = e.target as HTMLElement; if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(t.tagName))) { e.preventDefault(); setFind(true); } if (e.key === 'Escape') { setFind(false); setMenu(false); ui.set({ open: false }); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  useEffect(() => { if (st.theme === 'auto' && PREVIEW) return; if (st.theme === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = st.theme; }, [st.theme]);
  useEffect(() => { if (PREVIEW) scrollTo(0, 0); setFind(false); setMenu(false); tip(null); }, [path]);
  const seg = path.split('?')[0].split('/').filter(Boolean), sport = /^nfl$/i.test(seg[0] ?? '') || /^nfl$/i.test(seg[1] ?? '') ? 'NFL' : /^nba$/i.test(seg[0] ?? '') || /^nba$/i.test(seg[1] ?? '') ? 'NBA' : null, l: League = (sport as League) ?? st.league;
  useEffect(() => { if (sport && sport !== st.league) settings.set((s) => ({ ...s, league: sport as League })); }, [sport]);
  const page = seg[0]?.length === 3 && sport ? seg[1] ?? '' : seg[0] ?? '', here = page === 'game' ? '' : page === 'player' ? 'props' : page === 'team' ? 'teams' : page;
  const dark = st.theme === 'dark' || (st.theme === 'auto' && matchMedia('(prefers-color-scheme:dark)').matches);
  useEffect(() => { document.title = `${NAV.find((n) => n[0] === here)?.[1] ?? 'CourtLine'} · ${l} · CourtLine`; }, [here, l]);
  return <>
    <header className="top"><div className="bar">
      <A to={lgPath(l, '')} className="logo" aria-label="CourtLine home"><svg width="24" height="24" viewBox="0 0 32 32" aria-hidden><path d="M2 17h28" stroke="currentColor" strokeWidth="2.6" /><rect x="5" y="5" width="5.4" height="10" fill="var(--over)" /><rect x="13.3" y="19" width="5.4" height="9" fill="var(--under)" /><rect x="21.6" y="9" width="5.4" height="6" fill="var(--over)" /></svg>CourtLine</A>
      <div className="lg" role="group" aria-label="League">{(['NBA', 'NFL'] as League[]).map((x) => <button key={x} aria-pressed={x === l} onClick={() => { settings.set((s) => ({ ...s, league: x })); const k = NAV.some((n) => n[0] === here) ? here : ''; go(['bets'].includes(k) ? `/${k}` : lgPath(x, k)); }}>{x}</button>)}</div>
      <nav className="nav" aria-label="Main">{NAV.map(([k, n]) => <A key={k} to={k === 'bets' ? '/bets' : lgPath(l, k)} aria-current={here === k && page !== 'settings' ? 'page' : undefined}>{n}</A>)}</nav>
      <button className="find push" onClick={() => setFind(true)} aria-label="Search players and teams"><Search size={16} /><span>Search</span><kbd>/</kbd></button>
      <button className="ic hide-m" aria-label={dark ? 'Use light theme' : 'Use dark theme'} title="Theme" onClick={() => settings.set((s) => ({ ...s, theme: dark ? 'light' : 'dark' }))}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
      <A to="/settings" className="ic hide-m" aria-label="Settings" title="Settings"><Settings2 size={18} /></A>
      <button className="slipb" onClick={() => ui.set({ open: !U.open })}>Slip{S.length > 0 && ` · ${S.length}`}</button>
      <button className="ic hide-d" aria-label="Menu" onClick={() => setMenu(true)}><Menu size={20} /></button>
    </div></header>
    {PREVIEW && ready && <p className="sm c" style={{ padding: '9px 14px', background: 'var(--ln2)', borderBottom: '1px solid var(--ln)' }}>Preview of the real site, frozen at {new Date(taken).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. Scores and prices update by themselves once it is running.</p>}
    <main key={err ? 'e' : 'm'}>{err ? <Fail e={err} retry={load} /> : !ready ? <Load h={180} n={3} /> : <Page page={page} seg={seg} l={l} />}</main>
    <footer className="foot"><span>CourtLine shows a dash when a number is missing. It never fills one in.</span><A className="u" to="/status">Data status</A><A className="u" to="/settings">Settings</A><span>For research only. If betting stops being fun, call 1-800-GAMBLER.</span></footer>
    <nav className="tabbar" aria-label="Main">{([['', 'Games', CalendarDays], ['props', 'Props', BarChart3], ['model', 'What works', Activity], ['bets', 'My bets', ListChecks]] as const).map(([k, n, I]) => <A key={k} to={k === 'bets' ? '/bets' : lgPath(l, k)} aria-current={here === k ? 'page' : undefined}><I size={20} />{n}</A>)}<button onClick={() => ui.set({ open: true })}><span className="bk" style={{ height: 20, minWidth: 26, fontSize: 13, background: S.length ? 'var(--btn)' : undefined, color: S.length ? 'var(--btnk)' : undefined }}>{S.length}</span>Slip</button></nav>
    {ready && U.open && <Slip />}
    {ready && find && <Find close={() => setFind(false)} l={l} />}
    {menu && <><div className="scrim" onClick={() => setMenu(false)} /><div className="dr" style={{ width: 280 }}><div className="row sp pad"><h2>{l}</h2><button className="ic" aria-label="Close" onClick={() => setMenu(false)}><X size={20} /></button></div>{NAV.concat([['settings', 'Settings'], ['status', 'Data status']]).map(([k, n]) => <A key={k} to={['bets', 'settings', 'status'].includes(k) ? `/${k}` : lgPath(l, k)} className="pad b" style={{ padding: '12px 18px', borderTop: '1px solid var(--ln2)' }}>{n}</A>)}<button className="pad b" style={{ padding: '12px 18px', borderTop: '1px solid var(--ln2)' }} onClick={() => settings.set((s) => ({ ...s, theme: dark ? 'light' : 'dark' }))}>{dark ? 'Light' : 'Dark'} theme</button></div></>}
    <TipLayer />
  </>;
}
function Page({ page, seg, l }: { page: string; seg: string[]; l: League }) {
  switch (page) {
    case '': return <Games l={l} />;
    case 'game': return <GamePage id={`${seg[1]?.toUpperCase()}:${seg[2]}`} />;
    case 'props': return <Props l={l} />;
    case 'player': return <PlayerPage key={seg[2]} id={`${seg[1]?.toUpperCase()}:${seg[2]}`} />;
    case 'leaders': return <Leaders key={l} l={l} />;
    case 'teams': return <Teams key={l} l={l} />;
    case 'team': return <TeamPage key={seg[2]} l={l} t={(seg[2] ?? '').toUpperCase()} />;
    case 'defense': return <Defense key={l} l={l} />;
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
