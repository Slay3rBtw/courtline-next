import { marketName, type League } from '../../shared/markets.ts';
import { day, field, odds, sgn, spread, team, time, useApi, useQuery, spct } from '../lib.ts';
import { A, Book, Empty, Face, Fail, gLink, Inj, Load, Logo, pLink, useReveal } from '../ui.tsx';

export const wxText = (w: any) => (w && w.temp != null ? `${w.temp}°F, wind ${w.wind ?? 0} mph${w.rain != null ? `, ${w.rain}% rain` : ''}` : null);
export function Games({ l }: { l: League }) {
  const [q, set] = useQuery({ d: '' }), { d, err, retry } = useApi(`slate/${l}?d=${q.d}`), mv = useApi<any[]>(`movers/${l}`), inj = useApi<any[]>(`injuries/${l}`), ref = useReveal(`${l}${d?.day}`);
  if (err && !d) return <Fail e={err} retry={retry} />;
  if (!d) return <Load h={190} n={3} />;
  const lab = (x: any) => (l === 'NBA' ? [day(Date.parse(`${x.k}T12:00:00`), { weekday: 'short' }), day(Date.parse(`${x.k}T12:00:00`), { month: 'short', day: 'numeric' })] : [day(x.t, { month: 'short', day: 'numeric' }), x.k[0] === 'P' ? 'Playoffs' : `Week ${x.k.slice(1)}`]);
  const near = d.days.findIndex((x: any) => x.k === d.day), days = d.days.slice(Math.max(0, near - 40), near + 40), pre = d.games.filter((g: any) => g.state === 'pre'), ids = new Set(pre.flatMap((g: any) => [g.home, g.away])), soon = (x: any) => (pre.length ? ids.has(x.team) : x.next && x.next.start < Date.now() + 36 * 3600e3);
  const outs = (inj.d ?? []).filter((x) => soon(x) && /out|reserve|doubt|question|day-to-day/i.test(x.inj.status) && x.v && (l === 'NBA' ? x.v.min >= 22 : x.v.snapPct >= 50)).sort((a, b) => (l === 'NBA' ? b.v.min - a.v.min : b.v.snapPct - a.v.snapPct)).slice(0, 10), up = d.day === d.now || d.games.some((g: any) => g.state === 'pre');
  const live = d.games.filter((g: any) => g.state === 'in'), rest = d.games.filter((g: any) => g.state !== 'in');
  return <>
    <h1 className="hide-d" style={{ marginBottom: 10 }}>{l} games</h1>
    <div className="days" ref={ref} role="group" aria-label={l === 'NBA' ? 'Date' : 'Week'}>{days.map((x: any) => <button key={x.k} aria-pressed={x.k === d.day} onClick={() => set({ d: x.k })}><span className="xs">{lab(x)[0]}</span><b>{lab(x)[1]}</b><span className="xs">{x.n} {x.n === 1 ? 'game' : 'games'}</span></button>)}</div>
    {!d.games.length ? <div className="card"><Empty t="No games on this date" /></div> : <div className="games">{[...live, ...rest].map((g: any) => <GameCard key={g.id} g={g} />)}</div>}
    {up && <div className="g2" style={{ marginTop: 30 }}>
      <section className="card"><div className="t"><h2>Biggest line moves</h2><span className="sm dim">since each book opened the prop</span></div>
        {!mv.d ? <div className="pad"><Load h={200} /></div> : !mv.d.length ? <Empty t="No real moves yet"><p>Prices are checked every 8 minutes.</p></Empty> : <div className="tw" style={{ marginTop: 8 }}><table><tbody>{mv.d.slice(0, 9).map((x, i) => <tr key={i} className="h"><td><A to={pLink(x.p.id, x.m)} className="row"><Face id={x.p.id} name={x.p.name} s={32} /><span><b>{x.p.name}</b><br /><span className="sm dim">{x.p.team} · {marketName(l, x.m)}</span></span></A></td><td><Move x={x} /></td><td><Book b={x.b} /></td></tr>)}</tbody></table></div>}
        <div className="src">Opening and current prices come from DraftKings, Unibet and Bovada.</div></section>
      <section className="card"><div className="t"><h2>Missing or in doubt</h2><span className="sm dim">{pre.length ? 'regulars on this slate' : 'regulars, next 36 hours'}</span></div>
        {!inj.d ? <div className="pad"><Load h={200} /></div> : !outs.length ? <Empty t="No regulars are listed" /> : <div className="tw" style={{ marginTop: 8 }}><table><tbody>{outs.map((x) => <tr key={x.id} className="h"><td><A to={pLink(x.id)} className="row"><Face id={x.id} name={x.name} s={32} /><span><b>{x.name}</b><br /><span className="sm dim">{x.team} · {x.inj.part ?? x.pos}</span></span></A></td><td className="sm mut">{l === 'NBA' ? `${x.v.min} min, ${x.v.pts} pts` : `${x.v.snapPct}% of snaps`}</td><td><Inj i={x.inj} /></td></tr>)}</tbody></table></div>}
        <div className="src">ESPN injury report, checked every 10 minutes. <A className="u" to={`/${l.toLowerCase()}/injuries`}>Every injury</A></div></section>
    </div>}
  </>;
}
export function Move({ x }: { x: any }) {
  if (x.dl) return <span><span className="dim">{x.l0}</span> to <b>{x.l}</b> <span className="sm" style={{ whiteSpace: 'nowrap' }}><i className="dot" style={{ background: x.dl > 0 ? 'var(--over)' : 'var(--under)' }} /> {x.dl > 0 ? 'up' : 'down'} {Math.abs(x.dl)}</span></span>;
  return <span>Over {x.l}: <span className="dim">{odds(x.o0)}</span> to <b>{odds(x.o)}</b> <span className="sm"><i className="dot" style={{ background: x.dp > 0 ? 'var(--over)' : 'var(--under)' }} /> {spct(x.dp, 0)}</span></span>;
}
export function GameCard({ g }: { g: any }) {
  const l = g.league as League, c = g.odds?.close ?? g.odds?.open, w = wxText(g.wx), done = g.state === 'post';
  const T = ({ s }: { s: 'home' | 'away' }) => { const t = team(l, g[s]), me = s === 'home' ? g.hs : g.as, op = s === 'home' ? g.as : g.hs, sp = c?.spread == null ? null : s === 'home' ? c.spread : -c.spread || 0; return <div className="tm" style={field(t)}><Logo l={l} t={t.abbr} s={34} /><div><div className={`nm ${done && me < op ? 'lose' : ''}`}>{t.nick}</div><div className="xs dim">{g[`${s}Rec`] ?? t.city}{g.out?.[s] ? ` · ${g.out[s]} out` : ''}</div></div>{g.state === 'pre' ? <span className="r"><b>{spread(sp)}</b><br /><span className="xs dim">{odds(s === 'home' ? c?.mh : c?.ma)}</span></span> : <span className={`sc ${done && me < op ? 'lose' : ''}`}>{me}</span>}</div>; };
  return <A to={gLink(g.id)} className="card gm"><div className="hdr"><span>{g.state === 'in' ? <><span className="tag live">Live</span> {g.detail}</> : done ? g.detail : time(g.start)}{g.note ? ` · ${g.note}` : ''}</span><span className="el dim">{g.tv?.[0] ?? ''}</span></div><T s="away" /><T s="home" />
    <div className="ft">{done && g.res ? <><div><span className="xs dim">Closed</span><br />{g.home} {spread(g.res.spread)}</div><div><span className="xs dim">Covered</span><br />{g.res.ats === 'P' ? 'Push' : g.res.ats ? (g.res.ats === 'W' ? g.home : g.away) : '–'}</div><div><span className="xs dim">Total {g.res.total ?? ''}</span><br />{g.res.ou === 'O' ? 'Over' : g.res.ou === 'U' ? 'Under' : g.res.ou ? 'Push' : '–'}</div></> : <><div><span className="xs dim">Total</span><br />{c?.total ?? '–'}</div><div><span className="xs dim">Our total</span><br />{g.proj?.total ?? '–'}</div><div><span className="xs dim">Our line</span><br />{g.proj ? `${g.home} ${sgn(g.proj.spread, 1)}` : '–'}</div></>}</div>
    {w && g.state === 'pre' && <div className="hdr" style={{ border: 0, borderTop: '1px solid var(--ln2)' }}><span>{w}</span></div>}</A>;
}
