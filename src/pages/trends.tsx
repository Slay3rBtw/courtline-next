import { useMemo } from 'react';
import { marketName, marketsFor, type League } from '../../shared/markets.ts';
import { pct, spct, team, time, useApi, useQuery } from '../lib.ts';
import { A, Chip, Empty, Fail, Grade, Inj, Load, Logo, Multi, pLink, Price, Seg, TeamFace } from '../ui.tsx';
import { More } from '../account.tsx';
import { propLeg } from './props.tsx';

const KIND: [string, string, string[]][] = [['', 'All', []], ['form', 'Recent form', ['l10', 'l20']], ['venue', 'Home and away', ['home', 'away']], ['h2h', 'Against this team', ['h2h']], ['spread', 'Favorite or underdog', ['fav', 'dog']], ['def', 'Kind of defense', ['top', 'low']], ['wo', 'Teammate out', ['wo']], ['b2b', 'Back-to-back', ['b2b']]];
/** Where the streak comes from, in words. */
const where = (t: any, l: League, opp: string) => ({ l10: `in ${t.w} of the last ${t.n} games`, l20: `in ${t.w} of the last ${t.n} games`, home: `in ${t.w} of the last ${t.n} home games`, away: `in ${t.w} of the last ${t.n} road games`, h2h: `in ${t.w} of the last ${t.n} against the ${team(l, opp).nick}`, fav: `in ${t.w} of the last ${t.n} as a favorite`, dog: `in ${t.w} of the last ${t.n} as an underdog`, b2b: `in ${t.w} of ${t.n} back-to-backs this season`, top: `in ${t.w} of the last ${t.n} against tough defenses for the position`, low: `in ${t.w} of the last ${t.n} against soft defenses for the position`, wo: `in ${t.w} of ${t.n} this season without ${t.who}` })[t.k as string] ?? `in ${t.w} of ${t.n}`;
const said = (l: League, m: string) => { const n = marketName(l, m); return /[A-Z]{2,}|\+/.test(n) ? n : n.toLowerCase(); };

export function Trends({ l }: { l: League }) {
  const [q, set] = useQuery({ k: '', side: '', m: '', g: '', s: 'sc' }), { d, err, retry } = useApi(`trends/${l}`), lab = useApi(`lab/${l}`);
  const list = useMemo(() => { const K = KIND.find((k) => k[0] === q.k)?.[2] ?? [], M = q.m ? new Set(q.m.split(',')) : null, G = q.g ? new Set(q.g.split(',')) : null, gs = (t: any) => (t.gr == null ? -1 : t.side === 'under' ? 100 - t.gr : t.gr); return (d?.list ?? []).filter((t: any) => (!K.length || K.includes(t.k)) && (!q.side || t.side === q.side) && (!M || M.has(t.m)) && (!G || G.has(t.g))).sort((a: any, b: any) => (q.s === 'gr' ? gs(b) - gs(a) : q.s === 'a' ? a.imp - b.imp : q.s === 'n' ? b.n - a.n : b.sc - a.sc)); }, [d, q.k, q.side, q.m, q.g, q.s]);
  if (err && !d) return <Fail e={err} retry={retry} />;
  if (!d) return <Load h={210} n={4} />;
  const an = lab.d?.angles.filter((a: any) => ['h10o', 'h10u'].includes(a.k)) ?? [], have = new Set(d.list.map((t: any) => t.m)), n = an.reduce((a: number, x: any) => a + x.n, 0), win = n ? an.reduce((a: number, x: any) => a + x.win * x.n, 0) / n : null, roi = n && an.every((x: any) => x.roi != null) ? an.reduce((a: number, x: any) => a + x.roi * x.n, 0) / n : null;
  return <>
    <div className="row wrap" style={{ marginBottom: 14, gap: 9 }}><h1 style={{ marginRight: 8 }}>{l} trends</h1><Seg label="Side" v={q.side} on={(side) => set({ side })} o={[['', 'Both'], ['over', 'Overs'], ['under', 'Unders']]} /><Multi all="All markets" v={q.m} on={(m) => set({ m })} o={marketsFor(l).filter((m) => have.has(m.key)).map((m) => ({ k: m.key, n: m.label }))} /><Multi all="All games" v={q.g} on={(g) => set({ g })} o={d.games.map((g: any) => ({ k: g.id, s: `${g.away} @ ${g.home}`, n: `${g.away} at ${g.home}`, c: time(g.start) }))} /><label className="row sm mut">Sort by<select value={q.s} onChange={(e) => set({ s: e.target.value })}><option value="sc">Strongest against the price</option><option value="n">Longest sample</option><option value="gr">Best matchup</option><option value="a">Longest odds</option></select></label></div>
    <div className="chips" role="group" aria-label="Kind of trend" style={{ marginBottom: 9 }}>{KIND.filter((k) => !k[2].length || d.list.some((t: any) => k[2].includes(t.k))).map(([k, nm]) => <Chip key={k} on={q.k === k} onClick={() => set({ k })}>{nm}</Chip>)}</div>
    {win != null && <p className="note" style={{ marginBottom: 12 }}><b className="ink">Streaks are popular and already priced in.</b> Betting every {l} prop that hit 8 or more of its last 10 won {pct(win, 1)} this season{roi != null ? ` and returned ${spct(roi)}` : ''} across {n.toLocaleString()} bets. Use these to find players worth a closer look. <A className="u" to={`/${l.toLowerCase()}/model`}>See the test</A></p>}
    {!list.length ? <div className="card"><Empty t={d.list.length ? 'No trends match these filters' : 'No strong trends yet'}><p>{d.list.length ? 'Loosen a filter to see more.' : 'They appear once books post props for the next games.'}</p></Empty></div> : <div className="feed">{list.map((t: any) => <Trd key={`${t.g}${t.p}${t.m}${t.side}`} t={t} p={d.players[t.p]} g={d.games.find((g: any) => g.id === t.g)} l={l} />)}</div>}
    {d.locked > 0 && <More n={d.locked} what={`${l} trends`} />}
  </>;
}
function Trd({ t, p, g, l }: any) {
  const opp = g.home === p.team ? g.away : g.home, u = pLink(p.id, t.m, t.side === 'under' ? 'side=under' : ''), one = /TD|Touchdown/i.test(marketName(l, t.m)) && t.line === 0.5;
  return <article className="card trd"><A to={u} className="bd"><div className="row" style={{ gap: 13 }}><TeamFace p={p} l={l} s={42} /><span className="gr"><b className="el" style={{ display: 'block', fontSize: 14 }}>{p.name}</b><span className="xs dim row" style={{ gap: 5 }}>{p.pos} · {g.home === p.team ? 'vs' : 'at'} <Logo l={l} t={opp} s={14} />{opp} · {time(g.start)}</span></span><Inj i={p.inj} /><Grade g={t.gr == null ? null : { s: t.gr, pos: null, team: null, pace: null, fit: null }} side={t.side} opp={opp} /></div>
    <p className="say"><b>{t.side === 'over' ? 'Over' : 'Under'} {one ? '' : `${t.line} `}{said(l, t.m)}</b> {where(t, l, opp)}. Average {t.avg}.</p><span className={t.side === 'under' ? 'flip' : ''}><Bars v={t.v} line={t.line} /></span></A>
    <div className="ftx"><Price leg={propLeg(l, { g: t.g, m: t.m, line: t.line }, p, g, t.side, { b: t.b, l: t.line, a: t.a })} /><span className="sm mut c">Hit <b className="good">{pct(t.w / t.n)}</b></span><span className="sm mut c">Price needs <b className="ink">{pct(t.imp)}</b></span><span className="sm mut c hide-m">Season <b className="ink">{t.sz ? pct(t.sz[t.side === 'over' ? 0 : 1] / t.sz[2]) : '–'}</b></span></div></article>;
}
/** One bar per game with its value inside, and the line across. */
function Bars({ v, line }: { v: number[]; line: number }) {
  const m = Math.max(line * 1.15, 1, ...v), H = 62;
  return <span style={{ display: 'flex', gap: 3, height: H, alignItems: 'end', position: 'relative' }}>{v.map((x, i) => { const h = Math.max(4, (x / m) * H), inn = h > 17; return <span key={i} style={{ flex: '1 1 0', maxWidth: 34, height: h, borderRadius: 3, background: x > line ? 'var(--over)' : x < line ? 'var(--under)' : 'var(--push)', position: 'relative' }}><b style={{ position: 'absolute', left: 0, right: 0, textAlign: 'center', fontSize: v.length > 15 ? 9 : 10.5, lineHeight: 1, ...(inn ? { bottom: 4, color: '#fff' } : { bottom: h + 3, color: 'var(--ink2)' }) }}>{x}</b></span>; })}<i style={{ position: 'absolute', left: 0, right: 0, bottom: (line / m) * H, borderTop: '1.5px dashed var(--ink)', opacity: 0.75 }} /></span>;
}
