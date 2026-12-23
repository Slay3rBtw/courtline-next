import { marketName, type League } from '../../shared/markets.ts';
import { noVig } from '../../shared/odds.ts';
import { day, field, gate, num, odds, pct, spread, team, time, useApi, useQuery, when } from '../lib.ts';
import { A, Book, Cut, Empty, Face, Fail, Ghost, gLink, Grade, Inj, InjOf, Load, Logo, pLink, tLink, useReveal } from '../ui.tsx';
import { Mini } from '../charts.tsx';
import { vis } from '../viz.tsx';

const WHY: Record<string, string> = { l10: 'lately', l20: 'lately', home: 'at home', away: 'on the road', h2h: 'vs them', fav: 'favored', dog: 'underdog', b2b: 'back to back', top: 'vs tough D', low: 'vs soft D', wo: 'mate out' };
/** Two teams in nearly the same colour would blur together, so the home side switches to its second colour. */
const apart = (a: { color: string }, b: { color: string; alt: string }) => { const n = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), d = (x: string, y: string) => Math.hypot(...n(x).map((v, i) => v - n(y)[i])), pale = n(b.alt).reduce((x, y) => x + y, 0) > 560; return d(a.color, b.color) < 95 ? (pale ? '#28324a' : b.alt) : b.color; };
export const wxText = (w: any) => (w && w.temp != null ? `${w.temp}°F, wind ${w.wind ?? 0} mph${w.rain != null ? `, ${w.rain}% rain` : ''}` : null);
export function Games({ l }: { l: League }) {
  const [q, set] = useQuery({ d: '' }), { d, err, retry } = useApi(`slate/${l}?d=${q.d}`), mv = useApi<any[]>(`movers/${l}`), bd = useApi(`board/${l}`), inj = useApi<any[]>(`injuries/${l}`), ref = useReveal(`${l}${d?.day}`);
  if (err && !d) return <Fail e={err} retry={retry} />;
  if (!d) return <Load h={190} n={3} />;
  const lab = (x: any) => (l === 'NBA' ? [day(Date.parse(`${x.k}T12:00:00`), { weekday: 'short' }), day(Date.parse(`${x.k}T12:00:00`), { month: 'short', day: 'numeric' })] : [day(x.t, { month: 'short', day: 'numeric' }), x.k[0] === 'P' ? 'Playoffs' : `Week ${x.k.slice(1)}`]);
  const near = d.days.findIndex((x: any) => x.k === d.day), days = d.days.slice(Math.max(0, near - 40), near + 40), pre = d.games.filter((g: any) => g.state === 'pre'), ids = new Set(pre.flatMap((g: any) => [g.home, g.away])), soon = (x: any) => (pre.length ? ids.has(x.team) : x.next && x.next.start < Date.now() + 36 * 3600e3);
  const outs = (inj.d ?? []).filter((x) => soon(x) && /out|reserve|doubt|question|day-to-day/i.test(x.inj.status) && x.v && (l === 'NBA' ? x.v.min >= 22 : x.v.snapPct >= 50)).sort((a, b) => (l === 'NBA' ? b.v.min - a.v.min : b.v.snapPct - a.v.snapPct)).slice(0, 10), up = d.day === d.now || d.games.some((g: any) => g.state === 'pre');
  const live = d.games.filter((g: any) => g.state === 'in'), rest = d.games.filter((g: any) => g.state !== 'in');
  const best = (g: any) => (bd.d?.rows ?? []).filter((r: any) => r.g === g.id && r.gr && !r.m.includes('.') && r.l10?.[2] >= 8 && ['pts', 'reb', 'ast', 'pra', 'tpm', 'passYds', 'rushYds', 'recYds', 'rec'].includes(r.m)).map((r: any) => { const o = r.l10[0] / r.l10[2], u = r.l10[1] / r.l10[2], a = r.gr.s / 100 + o, b = 1 - r.gr.s / 100 + u; return { r, side: a >= b ? 'over' : 'under', s: Math.max(a, b), p: bd.d.players[r.p] }; }).filter((x: any) => x.r[x.side]).sort((a: any, b: any) => b.s - a.s).filter((x: any, i: number, a: any[]) => a.findIndex((y) => y.r.p === x.r.p) === i).slice(0, 2);
  const lead = live[0] ?? pre.map((g: any) => ({ g, n: Math.max(0, ...(bd.d?.rows ?? []).filter((r: any) => r.g === g.id && r.m === (l === 'NBA' ? 'pts' : 'passYds')).map((r: any) => r.line)) })).sort((a: any, b: any) => b.n - a.n)[0]?.g ?? d.games.at(-1), list = [...live, ...rest].filter((g: any) => g !== lead);
  const go2 = `/${l.toLowerCase()}`;
  return <>
    <h1 className="hide-d" style={{ marginBottom: 12 }}>{l} games</h1>
    <div className="days" ref={ref} role="group" aria-label={l === 'NBA' ? 'Date' : 'Week'}>{days.map((x: any) => <button key={x.k} aria-pressed={x.k === d.day} onClick={() => set({ d: x.k })}>{lab(x)[0]}<b>{lab(x)[1]}</b>{x.n} {x.n === 1 ? 'game' : 'games'}</button>)}</div>
    {!d.games.length ? <div className="card"><Empty t="No games on this date" /></div> : <>
      {lead && <Poster g={lead} stars={starsOf(lead, bd.d)} />}
      {up && <RunRail l={l} />}
      {list.length > 0 && <><div className="sec"><h2>{lead ? 'More games' : 'Games'}</h2></div><div className="games">{list.map((g: any) => <GameCard key={g.id} g={g} best={g.state === 'pre' ? best(g) : []} />)}</div></>}</>}
    {up && <div className="g2" style={{ marginTop: 30, alignItems: 'start' }}>
      <section className="card"><div className="t"><h2>Biggest line moves</h2><span className="sm dim">since opening</span></div>
        {mv.err && !mv.d ? <Closed /> : !mv.d ? <Load h={200} /> : !mv.d.length ? <Empty t="No real moves yet"><p>Prices are checked every 8 minutes.</p></Empty> : mv.d.slice(0, 8).map((x, i) => <A key={i} to={pLink(x.p.id, x.m)} className="row it"><Face id={x.p.id} name={x.p.name} s={38} /><span className="gr"><span className="row" style={{ gap: 6 }}><b className="el">{x.p.name}</b><Inj i={x.p.inj} /></span><span className="xs dim">{x.p.team} · {marketName(l, x.m, true)}</span></span><span className="r sm"><Move x={x} /></span><Book b={x.b} /></A>)}</section>
      <section className="card"><div className="t"><h2>Missing or in doubt</h2><A className="u sm mut" to={`${go2}/injuries`}>Every injury</A></div>
        {!inj.d ? <Load h={200} /> : !outs.length ? <Empty t="No regulars are listed" /> : outs.slice(0, 8).map((x) => <A key={x.id} to={pLink(x.id)} className="row it"><Face id={x.id} name={x.name} s={38} /><span className="gr"><b className="el" style={{ display: 'block' }}>{x.name}</b><span className="xs dim">{x.team} · {l === 'NBA' ? `${x.v.min} min, ${x.v.pts} pts` : `${x.v.snapPct}% of snaps`}</span></span><Inj i={x.inj} /></A>)}</section></div>}
  </>;
}
const Closed = () => <p className="pad mut"><button className="u b ink" onClick={() => gate.set({ why: 'page' })}>Create a free account</button> to see these.</p>;
/** Players on a streak, each with the price to get on or off it. */
export function RunRail({ l }: { l: League }) {
  const tr = useApi(`trends/${l}`);
  const top = (tr.d?.list ?? []).filter((t: any, i: number, a: any[]) => a.findIndex((y) => y.p === t.p) === i).slice(0, 12), go2 = `/${l.toLowerCase()}`;
  return top.length ? <><div className="sec"><h2>On a run</h2><A to={`${go2}/trends`} className="u sm mut">All trends</A></div><div className="rail2">{top.map((t: any) => { const p = tr.d.players[t.p], T = team(l, p.team); return <A key={t.p + t.m + t.side} to={pLink(t.p, t.m, t.side === 'under' ? 'side=under' : '')} className={`pcv ${t.side === 'under' ? 'flip' : ''}`} style={field(T)}><span className="pic"><Ghost l={l} t={p.team} style={{}} /><Cut id={p.id} /></span><span className="bd"><span style={{ minWidth: 0 }}><span className="row" style={{ gap: 6 }}><b className="el nmx">{p.name}</b><Inj i={p.inj} /></span><span className="mut sm">{t.side === 'over' ? 'Over' : 'Under'} {t.line} {marketName(l, t.m, true)}</span></span><span className="row sp"><span><span className="ln good">{t.w}/{t.n}</span> <span className="xs dim">{WHY[t.k] ?? ''}</span></span><span className="b">{odds(t.a)}</span></span><Mini v={t.v.slice(-12)} line={t.line} w={184} h={34} /></span></A>; })}</div></> : null;
}
export interface Star { id: string; name: string; note: string }
/** The player with the highest points or passing line on each side. */
export const starsOf = (g: any, b: any): { away?: Star; home?: Star } => { const l = g.league as League, f = (t: string) => { for (const m of l === 'NBA' ? ['pts'] : ['passYds', 'rushYds', 'recYds']) { const r = (b?.rows ?? []).filter((x: any) => x.g === g.id && x.m === m && b.players[x.p]?.team === t).sort((x: any, y: any) => y.line - x.line)[0]; if (r) return { id: r.p, name: b.players[r.p].name, note: `${r.line} ${marketName(l, m, true)}` }; } return undefined; }; return { away: f(g.away), home: f(g.home) }; };
/** One game as a poster: both teams' colours, their lead players, and the numbers between them. */
export function Poster({ g, stars, full, extra }: { g: any; stars: { away?: Star; home?: Star }; full?: boolean; extra?: { away?: string; home?: string } }) {
  const l = g.league as League, V = team(l, g.away), H = team(l, g.home), c = g.odds?.close ?? g.odds?.open, pre = g.state === 'pre', wp = pre ? noVig(c?.mh ?? null, c?.ma ?? null) : null, fav = c?.spread == null ? null : c.spread <= 0 ? `${g.home} ${spread(c.spread)}` : `${g.away} ${spread(-c.spread)}`, imp = c?.total != null && c.spread != null ? `${num((c.total + c.spread) / 2)}–${num((c.total - c.spread) / 2)}` : '–';
  const sd = (s: 'away' | 'home') => { const t = s === 'home' ? H : V, p = stars[s], r = s === 'home'; return <div className={`sd${r ? ' rt' : ''}`}><Ghost l={l} t={t.abbr} style={r ? { right: '-14%' } : { left: '-14%' }} /><div style={{ position: 'relative' }}><A to={tLink(l, t.abbr)}><div className="tn">{t.nick}</div></A><div className="rec">{[g[`${s}Rec`], extra?.[s] ?? (pre && g.out?.[s] ? `${g.out[s]} out` : null)].filter(Boolean).join(' · ')}</div></div>{p ? <><Cut id={p.id} /><A to={pLink(p.id)} className="cap2"><b>{p.name}</b> <InjOf id={p.id} /> {p.note}</A></> : <span style={{ position: 'relative', alignSelf: 'center', padding: '14px 0 26px' }}><Logo l={l} t={t.abbr} s={120} /></span>}</div>; };
  return <section className="poster" style={{ '--t1': V.color, '--t2': apart(V, H) } as React.CSSProperties}>{sd('away')}{sd('home')}
    <div className="md"><span className="b">{g.state === 'in' ? <><span className="tag live">Live</span> {g.detail}</> : pre ? when(g.start) : `${g.detail ?? 'Final'}, ${day(g.start, { month: 'short', day: 'numeric' })}`}</span>
      <span className="big hd">{pre ? fav ?? 'vs' : `${g.as} – ${g.hs}`}</span>
      {wp && <div style={{ width: '100%' }}><div className="wp"><i style={{ width: `${100 * wp.under}%`, background: '#fff', borderRadius: 4 }} /><i style={{ flex: 1, background: 'rgb(255 255 255/.38)', borderRadius: 4 }} /></div><div className="row sp" style={{ marginTop: 6, fontSize: 13 }}><span>{g.away} {pct(wp.under)}</span><span>{pct(wp.over)} {g.home}</span></div></div>}
      <div className="fs2"><div><span>{pre ? 'Total' : 'Closing total'}</span>{c?.total ?? '–'}</div><div><span>{pre ? 'Expected' : 'Closed'}</span>{pre ? imp : fav ?? '–'}</div></div>
      {!full && <A to={gLink(g.id)} className="btn">Open matchup</A>}</div></section>;
}
export function Move({ x }: { x: any }) {
  if (x.dl) return <span className="nw"><span className="dim">{x.l0}</span> to <b className={x.dl > 0 ? 'good' : 'bad'}>{x.l}</b></span>;
  return <span className="nw">O {x.l} <span className="dim">{odds(x.o0)}</span> to <b className={x.dp > 0 ? 'good' : 'bad'}>{odds(x.o)}</b></span>;
}
export function GameCard({ g, best = [] }: { g: any; best?: any[] }) {
  const l = g.league as League, c = g.odds?.close ?? g.odds?.open, w = wxText(g.wx), done = g.state === 'post', pre = g.state === 'pre', wp = noVig(c?.mh ?? null, c?.ma ?? null), imp = (h: boolean) => (c?.total != null && c.spread != null ? num((c.total - (h ? c.spread : -c.spread)) / 2) : '–'), res = g.res;
  const tm = (s: 'home' | 'away') => { const t = team(l, g[s]), h = s === 'home', me = h ? g.hs : g.as, op = h ? g.as : g.hs, sp = c?.spread == null ? null : h ? c.spread : -c.spread || 0; return <div className="tm" style={field(t)}><span className="bdg"><Logo l={l} t={t.abbr} s={32} /></span><div style={{ minWidth: 0 }}><div className={`nm ${done && me < op ? 'lose' : ''}`}>{t.nick}</div><div className="xs dim">{g[`${s}Rec`] ?? t.city}{pre && g.out?.[s] ? ` · ${g.out[s]} out` : ''}</div></div>{pre ? <span className="od"><span title="Spread">{spread(sp)}</span><span title="To win">{odds(h ? c?.mh : c?.ma)}</span></span> : <span className={`sc ${done && me < op ? 'lose' : ''}`}>{me}</span>}</div>; };
  const F: [string, React.ReactNode][] = done && res ? [['Closed', `${g.home} ${spread(res.spread)}`], ['Covered', res.ats === 'P' ? 'Push' : res.ats ? (res.ats === 'W' ? g.home : g.away) : '–'], ['Total', res.total ?? '–'], ['Went', res.ou === 'O' ? 'Over' : res.ou === 'U' ? 'Under' : res.ou ? 'Push' : '–']] : [['Total', c?.total ?? '–'], ['Expected', `${imp(false)}–${imp(true)}`], ['Our line', g.proj ? `${g.home} ${spread(g.proj.spread)}` : '–'], ['Our total', g.proj?.total ?? '–']];
  return <article className="card gm"><A to={gLink(g.id)}><div className="hdr"><span className="el">{g.state === 'in' ? <><span className="tag live">Live</span> {g.detail}</> : done ? g.detail : <b className="ink">{l === 'NFL' ? `${day(g.start, { weekday: 'short' })} ` : ''}{time(g.start)}</b>}{g.note ? ` · ${g.note}` : ''}</span><span className="el dim">{w && pre ? w : g.tv?.[0] ?? ''}</span></div>{tm('away')}{tm('home')}
    {pre && wp && <div style={{ padding: '8px 18px 6px' }}><div className="row sp sm mut" style={{ marginBottom: 6 }}><span>{g.away} {pct(wp.under)}</span><span className="dim">chance to win</span><span>{pct(wp.over)} {g.home}</span></div><div className="wp"><i style={{ width: `${100 * wp.under}%`, background: vis(team(l, g.away)), borderRadius: '3px 0 0 3px' }} /><i style={{ flex: 1, background: vis(team(l, g.home)), borderRadius: '0 3px 3px 0' }} /></div></div>}
    <div className="ft">{F.map(([k, v]) => <div key={k}><span className="cap">{k}</span>{v}</div>)}</div></A>
    {best.map((x) => <A key={x.r.p + x.r.m} to={pLink(x.r.p, x.r.m, x.side === 'under' ? 'side=under' : '')} className="pk"><Face id={x.p.id} name={x.p.name} s={30} /><span className="gr el"><b>{x.p.name}</b> <Inj i={x.p.inj} /> <span className="mut">{x.side === 'over' ? 'O' : 'U'} {x.r.line} {marketName(l, x.r.m, true)}</span></span><span className="xs mut nw">{x.r.l10[x.side === 'over' ? 0 : 1]} of last {x.r.l10[2]}</span><Grade g={x.r.gr} side={x.side} opp={x.r.opp} /></A>)}</article>;
}
