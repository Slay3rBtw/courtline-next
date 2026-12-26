/** All 30 NBA homes: a map of how they play, then a card for each. */
import { useMemo } from 'react';
import { ARENAS } from '../../shared/arenas.ts';
import { go, logo, num, team, useApi, useQuery } from '../lib.ts';
import { A, Fail, Load, Logo, Seg } from '../ui.tsx';
import { arenaName, METRICS, Photo, rankOf, spans, StadiumView, type Span } from '../stadium.tsx';
import { Scatter, vis } from '../viz.tsx';

export function Stadiums() {
  const { d, err, retry } = useApi('arenas'), [q, set] = useQuery({ span: 'now', by: 'tot' }), s = (q.span === 'all' ? 'all' : 'now') as Span, m = METRICS.find((x) => x.k === q.by) ?? METRICS[0];
  const list = useMemo(() => [...((d?.homes[s] ?? []) as any[])].sort((a, b) => (m.f(b) ?? -1e9) - (m.f(a) ?? -1e9)), [d, s, m]);
  if (err && !d) return <Fail e={err} retry={retry} />; if (!d) return <Load h={300} n={3} />;
  const other = METRICS.find((x) => x.k === (m.k === 'mar' ? 'tot' : 'mar'))!;
  return <><div className="ph"><div><h1>Stadiums</h1><p>Every NBA home: how many points its games have, how hard it is to win there, how visitors shoot, and how full it gets.</p></div><Seg label="Games counted" v={s} on={(x) => set({ span: x })} o={spans()} /></div>
    <section className="card"><div className="t"><h2>{m.n} and {other.n.toLowerCase()}</h2><select aria-label="Rank by" value={m.k} onChange={(e) => set({ by: e.target.value })}>{METRICS.map((x) => <option key={x.k} value={x.k}>{x.n}</option>)}</select></div><div style={{ padding: '0 12px 8px' }}><Scatter round={false} h={430} d={list.filter((x) => m.f(x) != null && other.f(x) != null).map((x) => ({ id: x.venue, name: arenaName(x.venue), sub: `${team('NBA', x.team).nick}, ${x.w}-${x.l} at home`, img: logo('NBA', x.team), x: m.f(x)!, y: other.f(x)!, on: () => go(`/nba/stadiums/${x.team}`) }))} xl={m.n} yl={other.n} fx={m.s} fy={other.s} /></div><div className="src">{m.hint}. Tap a logo to open that stadium.</div></section>
    <div className="sec"><h2>All 30, by {m.n.toLowerCase()}</h2></div>
    <div className="stgrid">{list.map((x) => { const a = ARENAS[x.venue], T = team('NBA', x.team), n = d.next[x.team]; return <A key={x.venue} to={`/nba/stadiums/${x.team}`} className="card stk1"><span className="ph1" style={{ '--tc': vis(T) } as React.CSSProperties}><Photo v={x.venue} w={500} alt="" /><b className="rkb">{rankOf(m, d.homes[s], x.venue) ?? '–'}</b><span className="big1">{m.f(x) == null ? '–' : m.s(m.f(x)!)}<small>{m.n}</small></span></span><span className="bd1"><span className="row"><Logo l="NBA" t={x.team} s={30} /><span className="gr"><b className="el">{arenaName(x.venue)}</b><small>{a.city}</small></span></span><span className="k3"><span><b>{x.w}-{x.l}</b><small>Record</small></span><span><b>{num(x.tot)}</b><small>Points</small></span><span><b>{x.att == null ? '–' : `${(x.att / 1000).toFixed(1)}k`}</b><small>Crowd</small></span></span><small className="nx1">{n ? <>{n.state === 'in' ? 'On now against' : 'Next:'} {team('NBA', n.away).nick}{n.state === 'in' ? '' : `, ${new Date(n.start).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`}</> : 'No home game planned yet'}</small></span></A>; })}</div>
    <p className="xs dim snote">Photos: Wikimedia Commons. Open a stadium for the author and license of its photo.</p></>;
}
export function StadiumPage({ t }: { t: string }) {
  const { d, err, retry } = useApi(`arenaof/${t}`); if (err && !d) return <Fail e={err} retry={retry} />; if (!d) return <Load h={300} n={3} />;
  const T = team('NBA', t), g = d.g;
  return <><div className="ph"><div><h1>{arenaName(d.venue)}</h1><p>{g.state === 'post' ? 'Seen through the last game here' : g.state === 'in' ? 'On now' : 'Next game here'}: <A className="u" to={`/game/${g.id.replace(':', '/')}`}>{team('NBA', g.away).nick} @ {T.nick}</A></p></div><A className="btn" to="/nba/stadiums">All 30 stadiums</A></div><StadiumView v={d} /></>;
}
/** The tab on a game page. */
export function StadiumTab({ id }: { id: string }) {
  const { d, err, retry } = useApi(`arena/${id}`); if (err && !d) return <Fail e={err} retry={retry} />; return d ? <StadiumView v={d} /> : <Load h={300} n={3} />;
}
