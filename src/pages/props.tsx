import { Search, SlidersHorizontal } from 'lucide-react';
import { useMemo, useState } from 'react';
import { market, marketName, marketsFor, splitKey, type League } from '../../shared/markets.ts';
import type { Leg } from '../../shared/grade.ts';
import { num, pct, spct, team, time, useApi, useMedia, useQuery, when } from '../lib.ts';
import { A, Chip, Def, Empty, Face, Fail, Hit, Inj, Load, pLink, Price, Seg, Th, tip, KV, useReveal } from '../ui.tsx';
import { Mini } from '../charts.tsx';

export const propLeg = (l: League, r: any, p: any, g: any, side: 'over' | 'under', q = r[side]): Leg => ({ kind: 'prop', g: r.g ?? g.id, league: l, p: p.id, m: r.m, side, line: q?.l ?? r.line, odds: q?.a ?? null, book: q?.b ?? null, label: p.name, sub: market(l, r.m)?.binary || r.m === 'atd' ? `${marketName(l, r.m)}${side === 'under' ? ', no' : ''}` : `${side === 'over' ? 'Over' : 'Under'} ${q?.l ?? r.line} ${marketName(l, r.m)}`, start: g.start });
/* Each preset names the closest filter we have scored against real closing lines, so nobody has to take it on faith. */
const PRE: { k: string; n: string; f: (r: any, s: 'over' | 'under') => boolean; a?: [string, string]; tip: string }[] = [
  { k: 'hot', n: 'Hit 8+ of last 10', f: (r, s) => r.l10?.[2] === 10 && r.l10[s === 'over' ? 0 : 1] >= 8, a: ['h10o', 'h10u'], tip: 'Cleared this line in at least 8 of the last 10 games' },
  { k: 'five', n: 'Perfect last 5', f: (r, s) => r.l5?.[2] === 5 && r.l5[s === 'over' ? 0 : 1] === 5, a: ['h5o', 'h5u'], tip: 'Every one of the last five' },
  { k: 'soft', n: 'Good matchup', f: (r, s) => !!r.d && (s === 'over' ? r.d[1] >= 0.05 : r.d[1] <= -0.05), tip: 'The defense moves this position at least 5% this way, compared with those players\' own averages' },
  { k: 'moved', n: 'Line moved your way', f: (r, s) => r.books.some((b: any) => b.l0 != null && (s === 'over' ? b.l > b.l0 : b.l < b.l0)), a: ['mvo', 'mvu'], tip: 'A book moved its number in this direction since it opened' },
  { k: 'split', n: 'Books disagree', f: (r) => new Set(r.books.map((b: any) => b.l)).size > 1, tip: 'Books are hanging different numbers, so the best line matters' },
  { k: 'steady', n: 'Steady scorers', f: (r) => { const v = r.vals.filter((x: any) => x != null); if (v.length < 8) return false; const m = v.reduce((a: number, b: number) => a + b, 0) / v.length; return m > 0 && Math.sqrt(v.reduce((a: number, b: number) => a + (b - m) ** 2, 0) / v.length) / m < 0.3; }, tip: 'Low game-to-game swing over the last 10' },
];
export function Props({ l }: { l: League }) {
  const [q, set] = useQuery({ side: 'over', m: '', g: '', pos: '', pre: '', s: '-l10', q: '', min: '', per: 'full', book: '' }), { d, err, retry } = useApi(`board/${l}`), lab = useApi(`lab/${l}`), wide = useMedia('(min-width:1021px)'), [n, setN] = useState(60), [more, setMore] = useState(false), ref = useReveal(`${l}${q.m}${!d}`);
  const side = q.side as 'over' | 'under', so = side === 'over' ? 0 : 1;
  const gm = useMemo(() => new Map<string, any>((d?.games ?? []).map((g: any) => [g.id, g])), [d]);
  const mks = useMemo(() => { const c = new Map<string, number>(); for (const r of d?.rows ?? []) if (!r.m.includes('.')) c.set(r.m, (c.get(r.m) ?? 0) + 1); return marketsFor(l).filter((m) => c.has(m.key)).map((m) => ({ k: m.key, n: m.label, c: c.get(m.key)! })); }, [d, l]), hasPer = useMemo(() => (d?.rows ?? []).some((r: any) => r.m.includes('.')), [d]);
  const rows = useMemo(() => {
    const pre = PRE.find((p) => p.k === q.pre), k = q.q.toLowerCase(), mn = Number(q.min) || 0, sortK = q.s.replace('-', ''), dir = q.s.startsWith('-') ? -1 : 1, rate = (h: any) => (h && h[2] ? h[so] / h[2] : null);
    const val = (r: any): number | string | null => { const p = d.players[r.p]; switch (sortK) { case 'name': return p.name; case 'line': return r.line; case 'l5': case 'l10': case 'l20': case 'sz': case 'h2h': return rate(r[sortK]) == null ? null : rate(r[sortK])! + r[sortK][2] / 1e4; case 'avg': return r.avg == null ? null : (r.avg - r.line) / Math.max(1, r.line); case 'proj': return r.proj == null ? null : (r.proj - r.line) / Math.max(1, r.line); case 'def': return r.d?.[0] ?? null; case 'ev': return r[side]?.ev ?? null; case 'time': return gm.get(r.g)?.start ?? 0; default: return null; } };
    return (d?.rows ?? []).filter((r: any) => { const p = d.players[r.p], b = splitKey(r.m); return (q.per === 'full' ? !b.period : !!b.period) && (q.m ? b.base === q.m : !market(l, r.m)?.binary && r.m !== 'atd') && (!q.g || r.g === q.g) && (!q.pos || p.pos === q.pos) && (!k || p.name.toLowerCase().includes(k) || p.team.toLowerCase() === k) && (!mn || (rate(r.l10) ?? 0) * 100 >= mn) && (!q.book || r.books.some((x: any) => x.b === q.book)) && (!pre || pre.f(r, side)) && r[side]; })
      .map((r: any) => [r, val(r)] as const).sort((a: any, b: any) => (a[1] == null ? 1 : b[1] == null ? -1 : a[1] < b[1] ? -dir : a[1] > b[1] ? dir : 0)).map((x: any) => x[0]);
  }, [d, q.side, q.m, q.g, q.pos, q.pre, q.s, q.q, q.min, q.per, q.book]);
  if (err && !d) return <Fail e={err} retry={retry} />;
  if (!d) return <Load h={90} n={7} />;
  const sort = (s: string) => set({ s }), pre = PRE.find((p) => p.k === q.pre), an = pre?.a && lab.d?.angles.find((a: any) => a.k === pre.a![so]);
  const books = [...new Set((d.rows as any[]).flatMap((r) => r.books.map((b: any) => b.b)))] as string[], active = [q.g, q.pos, q.min, q.book].filter(Boolean).length + (q.per !== 'full' ? 1 : 0);
  return <>
    <div className="ph"><div><h1>{l} props</h1><p>{d.rows.length.toLocaleString()} props across {d.games.length} {d.games.length === 1 ? 'game' : 'games'}, priced by {books.join(', ') || 'no book yet'}. Tap a price to add it to your slip.</p></div><Seg label="Side" v={side} on={(v) => set({ side: v })} o={[['over', 'Overs'], ['under', 'Unders']]} /></div>
    <div className="stack" style={{ gap: 9, marginBottom: 14 }}>
      <div className="chips" ref={ref} role="group" aria-label="Market"><Chip on={!q.m} onClick={() => set({ m: '' })}>All markets</Chip>{mks.map((m) => <Chip key={m.k} on={q.m === m.k} onClick={() => set({ m: q.m === m.k ? '' : m.k })}>{m.n} <span className="dim xs">{m.c}</span></Chip>)}</div>
      <div className="row wrap"><label className="row in" style={{ flex: '1 1 210px', maxWidth: 280 }}><Search size={15} className="dim" /><input value={q.q} onChange={(e) => set({ q: e.target.value })} placeholder="Player or team" aria-label="Filter by player or team" style={{ border: 0, background: 'none', outline: 0, width: '100%' }} /></label>
        <div className="chips" style={{ flex: '1 1 300px' }} role="group" aria-label="Quick filters">{PRE.map((p) => <Chip key={p.k} on={q.pre === p.k} title={p.tip} onClick={() => set({ pre: q.pre === p.k ? '' : p.k })}>{p.n}</Chip>)}</div>
        <button className="btn" aria-expanded={more} onClick={() => setMore(!more)}><SlidersHorizontal size={15} /> Filters{active ? ` · ${active}` : ''}</button></div>
      {more && <div className="card pad row wrap" style={{ gap: 14, alignItems: 'end' }}>
        <label className="lab">Game<select value={q.g} onChange={(e) => set({ g: e.target.value })}><option value="">All games</option>{d.games.map((g: any) => <option key={g.id} value={g.id}>{g.away} at {g.home}, {time(g.start)}</option>)}</select></label>
        <label className="lab">Position<select value={q.pos} onChange={(e) => set({ pos: e.target.value })}><option value="">Any</option>{(l === 'NBA' ? ['PG', 'SG', 'SF', 'PF', 'C'] : ['QB', 'RB', 'WR', 'TE', 'K']).map((p) => <option key={p}>{p}</option>)}</select></label>
        <label className="lab">Hit rate, last 10<select value={q.min} onChange={(e) => set({ min: e.target.value })}><option value="">Any</option>{[50, 60, 70, 80, 90].map((x) => <option key={x} value={x}>{x}% or more</option>)}</select></label>
        <label className="lab">Priced by<select value={q.book} onChange={(e) => set({ book: e.target.value })}><option value="">Any book</option>{books.map((b) => <option key={b}>{b}</option>)}</select></label>
        {hasPer && <label className="lab">Period<select value={q.per} onChange={(e) => set({ per: e.target.value })}><option value="full">Full game</option><option value="part">Quarters and halves</option></select></label>}
        <button className="btn" onClick={() => set({ g: '', pos: '', min: '', book: '', per: 'full', pre: '', q: '', m: '' })}>Clear all</button></div>}
      {an && an.n > 0 && <p className="note"><b>Does this filter work?</b> This season it picked {an.n.toLocaleString()} {l} {side}s at the closing line and won {pct(an.win, 1)}{an.roi != null ? `, a return of ${spct(an.roi)}` : ''}. {an.roi != null && an.roi < 0 ? 'On its own it has lost money.' : an.roi == null ? 'Closing prices were not published for these, so there is no return to show.' : ''} <A className="u" to={`/${l.toLowerCase()}/model`}>See every filter</A></p>}
    </div>
    {!rows.length ? <div className="card"><Empty t={d.rows.length ? 'No props match these filters' : 'No props are up yet'}><p>{d.rows.length ? 'Loosen a filter to see more.' : 'Books usually post player props the night before or the morning of a game.'}</p></Empty></div>
      : wide ? <div className="card tw stk"><table><thead><tr><Th k="name" s={q.s} on={sort} left>Player</Th><Th k="line" s={q.s} on={sort}>Line</Th><th>Best {side}</th><Th k="l5" s={q.s} on={sort}>Last 5</Th><Th k="l10" s={q.s} on={sort}>Last 10</Th><Th k="l20" s={q.s} on={sort}>Last 20</Th><Th k="sz" s={q.s} on={sort}>Season</Th><Th k="h2h" s={q.s} on={sort} title="Games against this opponent, last three seasons">Vs opp</Th><th>Last 10 games</th><Th k="avg" s={q.s} on={sort} title="Season average. Sorts by distance from the line.">Avg</Th><Th k="proj" s={q.s} on={sort} title="Our projection. Closing lines have been more accurate than it, so treat it as context.">Proj</Th><Th k="def" s={q.s} on={sort} title="Rank of what this defense allows to the position, against those players' own averages. 1 is the toughest.">Def rank</Th><Th k="ev" s={q.s} on={sort} title="Expected return of the best price against the fair price">Value</Th></tr></thead>
        <tbody>{rows.slice(0, n).map((r: any) => <Row key={`${r.g}${r.p}${r.m}`} r={r} p={d.players[r.p]} g={gm.get(r.g)} l={l} side={side} />)}</tbody></table></div>
      : <div className="stack" style={{ gap: 10 }}>{rows.slice(0, n).map((r: any) => <CardRow key={`${r.g}${r.p}${r.m}`} r={r} p={d.players[r.p]} g={gm.get(r.g)} l={l} side={side} />)}</div>}
    {rows.length > n && <p className="c" style={{ marginTop: 16 }}><button className="btn" onClick={() => setN(n + 100)}>Show more ({(rows.length - n).toLocaleString()} left)</button></p>}
    <p className="sm dim" style={{ marginTop: 16, maxWidth: '80ch' }}>Hit rates use the most common line across books and count real games only. "Value" is what the best price should return per bet, judged against the average of all books and how similar props have landed this season. Most values are below zero because the book's margin is real. Yes-or-no props, like {l === 'NBA' ? 'double-doubles' : 'anytime touchdowns'}, are under their own market.</p>
  </>;
}
const opp = (p: any, g: any) => (g.home === p.team ? `vs ${g.away}` : `at ${g.home}`);
const Ev = ({ q }: { q: any }) => (q?.ev == null ? <span className="dim">–</span> : <span className={q.ev > 0 ? 'good b' : 'dim'} onPointerMove={(e) => tip(e, <><b>Value</b><KV k="Fair chance" v={pct(q.p, 1)} /><KV k="Price" v={q.b} /><KV k="Return per 1 staked" v={spct(q.ev)} /></>)} onPointerLeave={() => tip(null)}>{spct(q.ev)}</span>);
const Moved = ({ r }: { r: any }) => { const b = r.books.find((x: any) => x.l0 != null && x.l !== x.l0); return b ? <span className="xs dim"><i className="dot" style={{ width: 7, height: 7, background: b.l > b.l0 ? 'var(--over)' : 'var(--under)' }} /> from {b.l0}</span> : null; };
function Row({ r, p, g, l, side }: any) {
  return <tr className="h"><td><A to={pLink(p.id, r.m)} className="row" style={{ borderLeft: `4px solid ${team(l, p.team).color}`, paddingLeft: 9 }}><Face id={p.id} name={p.name} s={36} /><span><b>{p.name}</b> <Inj i={p.inj} /><br /><span className="sm dim">{p.team} {opp(p, g)} · {p.pos}</span></span></A></td>
    <td>{market(l, r.m)?.binary || r.m === 'atd' ? null : <b>{r.line} </b>}<span className="mut">{marketName(l, r.m, true)}</span><br /><Moved r={r} /></td><td><Price leg={propLeg(l, r, p, g, side)} show={r[side].l !== r.line ? 'line' : 'price'} /></td>
    <td><Hit h={r.l5} side={side} n={false} /></td><td><Hit h={r.l10} side={side} n={false} /></td><td><Hit h={r.l20} side={side} n={false} /></td><td><Hit h={r.sz} side={side} n={false} /></td><td><Hit h={r.h2h} side={side} /></td><td><Mini v={r.vals} line={r.line} /></td><td>{num(r.avg)}</td><td>{num(r.proj)}</td><td><Def d={r.d} l={l} /></td><td><Ev q={r[side]} /></td></tr>;
}
function CardRow({ r, p, g, l, side }: any) {
  return <div className="card pcard" style={{ borderLeft: `4px solid ${team(l, p.team).color}` }}><div className="row sp"><A to={pLink(p.id, r.m)} className="row gr"><Face id={p.id} name={p.name} s={40} /><span className="gr"><b className="el" style={{ display: 'block' }}>{p.name}</b><span className="sm dim">{opp(p, g)}, {when(g.start)}</span></span></A><Price leg={propLeg(l, r, p, g, side)} show={r[side].l !== r.line ? 'line' : 'price'} /></div>
    <A to={pLink(p.id, r.m)} className="row sp"><span>{market(l, r.m)?.binary || r.m === 'atd' ? null : <span className="hd" style={{ fontSize: 26 }}>{r.line} </span>}<span className="mut">{marketName(l, r.m)}</span><br /><Moved r={r} /></span><Mini v={r.vals} line={r.line} w={110} h={34} /></A>
    <div className="row sp sm">{([['L5', r.l5], ['L10', r.l10], ['Season', r.sz]] as const).map(([n, h]) => <span key={n}><span className="dim">{n}</span> <Hit h={h} side={side} n={false} /></span>)}<span><span className="dim">Def</span> <Def d={r.d} l={l} /></span></div></div>;
}
