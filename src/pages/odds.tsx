import { useMemo, useState } from 'react';
import { BOOK_ORDER, bookMainLines } from '../../shared/gameline.ts';
import { market, marketName, marketsFor, splitKey, type League } from '../../shared/markets.ts';
import { implied, toDecimal } from '../../shared/odds.ts';
import { pct, spct, spread, time, team, when, odds as fmt, useApi, useQuery } from '../lib.ts';
import { A, Book, BookStack, Empty, Fail, GamePick, gLink, Inj, Load, Logo, Multi, pLink, Price, Seg, TeamFace } from '../ui.tsx';
import { propLeg } from './props.tsx';

type B = { b: string; l: number; o: number | null; u: number | null; l0: number | null; ts: number };
const money = (a: number | null) => toDecimal(a) ?? 0;
export function Odds({ l }: { l: League }) {
  const [q, set] = useQuery({ t: 'shop', m: '', g: '', q: '', s: 'gap', mb: '' }), { d, err, retry } = useApi(`board/${l}`), [n, setN] = useState(60);
  const base = useMemo(() => { const M = q.m ? new Set(q.m.split(',')) : null, G = q.g ? new Set(q.g.split(',')) : null, k = q.q.trim().toLowerCase(), minB = Number(q.mb) || 0; return (d?.rows ?? []).filter((r: any) => !splitKey(r.m).period && (M ? M.has(r.m) : !market(l, r.m)?.binary && r.m !== 'atd') && (!G || G.has(r.g)) && (!minB || r.books.length >= minB) && (!k || d.players[r.p].name.toLowerCase().includes(k) || d.players[r.p].team.toLowerCase() === k)); }, [d, q.m, q.g, q.q, q.mb]);
  /** Every pair of books where the over at one number and the under at another can both be taken. */
  const pairs = useMemo(() => { const out: any[] = []; for (const r of base) for (const x of r.books as B[]) for (const y of r.books as B[]) { if (x.b === y.b || x.o == null || y.u == null || x.l > y.l) continue; const cost = implied(x.o)! + implied(y.u)! - 1; out.push({ r, x, y, cost, gap: y.l - x.l, in: r.vals.filter((v: any) => v != null && v > x.l && v < y.l).length, n: r.vals.filter((v: any) => v != null).length }); } return out; }, [base]);
  if (err && !d) return <Fail e={err} retry={retry} />;
  if (!d) return <Load h={90} n={7} />;
  const present = new Set((d.rows as any[]).flatMap((r) => r.books.map((x: B) => x.b)));
  const books = [...BOOK_ORDER.filter((b) => present.has(b)), ...[...present].filter((b) => !(BOOK_ORDER as readonly string[]).includes(b))];
  const mids = pairs.filter((p) => p.gap > 0).sort((a, b) => a.cost - b.cost), arbs = pairs.filter((p) => p.cost < 0).sort((a, b) => a.cost - b.cost), have = new Set((d.rows as any[]).map((r) => r.m)), near = pairs.filter((p) => p.gap === 0 && p.cost >= 0).sort((a, b) => a.cost - b.cost).slice(0, 25);
  return <>
    <div className="row wrap" style={{ marginBottom: 10, gap: 7 }}><h1 style={{ marginRight: 4 }}>{l} odds</h1><Seg label="View" v={q.t} on={(t) => { set({ t }); setN(60); }} o={[['shop', 'Compare books'], ['mid', `Middles ${mids.length}`], ['arb', `Arbitrage ${arbs.length}`], ['games', 'Game lines']]} />
      {q.t !== 'games' && <><input className="in" placeholder="Player or team" aria-label="Filter by player or team" value={q.q} onChange={(e) => set({ q: e.target.value })} style={{ flex: '1 1 130px', maxWidth: 165 }} /><Multi all="All markets" v={q.m} on={(m) => set({ m })} o={marketsFor(l).filter((m) => have.has(m.key)).map((m) => ({ k: m.key, n: m.label }))} /><GamePick l={l} v={q.g} on={(g) => set({ g })} games={d.games} /><Seg label="Books" v={q.mb} on={(mb) => set({ mb })} o={[['', 'All'], ['2', '2+'], ['3', '3+'], ['4', '4']]} /></>}
      {q.t === 'shop' && <label className="row sm mut" style={{ gap: 6, marginLeft: 'auto' }}>Sort<select value={q.s} onChange={(e) => set({ s: e.target.value })} aria-label="Sort by"><option value="gap">Biggest disagreement</option><option value="books">Most books</option><option value="ev">Best value</option><option value="hold">Lowest margin</option></select></label>}</div>
    {q.t === 'shop' && <Shop a={base} d={d} l={l} books={books} s={q.s} n={n} more={() => setN(n + 80)} />}
    {q.t === 'mid' && <><p className="note" style={{ marginBottom: 10 }}>Two books hang different numbers. Take the over at the lower one and the under at the higher one, and both win if the result lands between them. The cost is what you lose when it does not.</p><Pairs a={mids} d={d} l={l} none="No middles right now" sub="Books agree on every line at the moment." mid /></>}
    {q.t === 'arb' && <><p className="note" style={{ marginBottom: 10 }}>A sure profit needs the two best prices to add up to less than 100%. These are rare, small, and often gone by the time you place the second side.</p><Pairs a={arbs} d={d} l={l} none="No arbitrage right now" sub="The closest pairs are below." />{near.length > 0 && <div><div className="sec"><h2>Closest to a fair price</h2><span className="sm dim">best over and best under at the same line</span></div><Pairs a={near} d={d} l={l} none="" sub="" /></div>}</>}
    {q.t === 'games' && <GameLines l={l} />}
  </>;
}
const Who = ({ r, d, l }: any) => { const p = d.players[r.p], g = d.games.find((x: any) => x.id === r.g); return <A to={pLink(p.id, r.m)} className="row" style={{ gap: 13, padding: '0 6px 0 14px' }}><span className="hide-m"><TeamFace p={p} l={l} s={34} /></span><span><b>{p.name}</b> <Inj i={p.inj} /><br /><span className="xs dim">{p.team} {g.home === p.team ? `vs ${g.away}` : `at ${g.home}`} · {time(g.start)}</span></span></A>; };
function Shop({ a, d, l, books, s, n, more }: any) {
  const best = (r: any, k: 'o' | 'u') => Math.max(...r.books.filter((x: B) => x[k] != null).map((x: B) => money(x[k])), 0), gap = (r: any) => { const L = r.books.map((x: B) => x.l); return Math.max(...L) - Math.min(...L); }, dis = (r: any) => { const o = r.books.filter((x: B) => x.o != null).map((x: B) => implied(x.o)!); return gap(r) / Math.max(2, r.line) * 6 + (o.length > 1 ? Math.max(...o) - Math.min(...o) : 0) + (r.books.length > 1 ? 0.0001 : -1); }, hold = (r: any) => { const o = Math.min(...r.books.filter((x: B) => x.o != null && x.l <= r.line).map((x: B) => implied(x.o)!)), u = Math.min(...r.books.filter((x: B) => x.u != null && x.l >= r.line).map((x: B) => implied(x.u)!)); return Number.isFinite(o + u) ? o + u - 1 : null; }, ev = (r: any) => Math.max(r.over?.ev ?? -9, r.under?.ev ?? -9);
  const rows = [...a].sort((x: any, y: any) => (s === 'books' ? y.books.length - x.books.length || dis(y) - dis(x) : s === 'ev' ? ev(y) - ev(x) : s === 'hold' ? (hold(x) ?? 9) - (hold(y) ?? 9) : dis(y) - dis(x)));
  if (!rows.length) return <div className="card"><Empty t="No props match these filters" /></div>;
  return <div className="card board stk oddt"><table><thead><tr><th>Player</th><th>Market</th>{books.map((b: string) => <th key={b} colSpan={3} style={{ borderLeft: '1px solid var(--ln)' }}><Book b={b} name s={17} /></th>)}<th style={{ borderLeft: '1px solid var(--ln)' }} title="Best over and best under together. Lower is better for you.">Best margin</th><th title="The market's chance of the over with the margin removed">Fair over</th><th>Best value</th></tr></thead><tbody>{rows.slice(0, n).map((r: any) => { const p = d.players[r.p], g = d.games.find((x: any) => x.id === r.g), lo = Math.min(...r.books.map((x: B) => x.l)), hi = Math.max(...r.books.map((x: B) => x.l)), bo = best(r, 'o'), bu = best(r, 'u'), h = hold(r), e = ev(r), es = (r.over?.ev ?? -9) >= (r.under?.ev ?? -9) ? 'over' : 'under';
    return <tr key={r.g + r.p + r.m} className="h"><td><Who r={r} d={d} l={l} /></td><td className="mut"><div className="colf" style={{ alignItems: 'center', gap: 3 }}><span>{marketName(l, r.m, true)}</span>{r.books.length >= 2 && <BookStack books={r.books.map((x: B) => x.b)} />}</div></td>{books.map((b: string) => { const x = r.books.find((y: B) => y.b === b) as B | undefined; if (!x) return <td key={b} colSpan={3} className="dim" style={{ borderLeft: '1px solid var(--ln2)' }}>–</td>; const top = (k: 'o' | 'u') => r.books.length > 1 && (hi > lo ? (k === 'o' ? x.l === lo : x.l === hi) : money(x[k]) === (k === 'o' ? bo : bu)), P = (k: 'o' | 'u') => (x[k] == null ? <span className="xs dim">{k === 'o' && x.u == null ? 'line only' : '–'}</span> : <span style={top(k) ? { boxShadow: '0 0 0 1.5px var(--hit)', borderRadius: 9, display: 'inline-block' } : undefined}><Price leg={{ ...propLeg(l, r, p, g, k === 'o' ? 'over' : 'under', { b: x.b, l: x.l, a: x[k] }), book: null }} /></span>); return [<td key={b + 1} style={{ borderLeft: '1px solid var(--ln2)' }}><b className={hi > lo && (x.l === lo || x.l === hi) ? 'good' : ''}>{x.l}</b>{x.l0 != null && x.l0 !== x.l && <><br /><span className="xs dim" title="Opened at">{x.l > x.l0 ? '▲' : '▼'} {x.l0}</span></>}</td>, <td key={b + 2} style={{ padding: '0 3px' }}>{P('o')}</td>, <td key={b + 3} style={{ padding: '0 9px 0 3px' }}>{P('u')}</td>]; })}<td className={h != null && h < 0.04 ? 'good b' : ''} style={{ borderLeft: '1px solid var(--ln2)' }}>{h == null ? '–' : spct(h)}</td><td>{pct(r.mkt, 1)}</td><td className={e > 0 ? 'good b' : 'dim'}>{e > -9 ? <>{es} {spct(e)}</> : '–'}</td></tr>; })}</tbody></table>{rows.length > n && <p className="c pad" style={{ position: 'sticky', left: 0 }}><button className="btn" onClick={more}>Show more of {rows.length.toLocaleString()}</button></p>}</div>;
}
/** Two bets, sized so either one returns the same amount. */
function Pairs({ a, d, l, none, sub, mid }: any) {
  if (!a.length) return none ? <div className="card"><Empty t={none}><p>{sub}</p></Empty></div> : null;
  return <div className="card board stk"><table><thead><tr><th>Player</th><th>Market</th><th>Take the over</th><th>Take the under</th>{mid && <><th>Wins both on</th><th>Landed there, last 10</th></>}<th>{mid ? 'Cost if it misses' : 'Margin'}</th>{mid && <th>Needs to land</th>}<th>Split of 100</th></tr></thead><tbody>{a.slice(0, 100).map((p: any) => { const pl = d.players[p.r.p], g = d.games.find((x: any) => x.id === p.r.g), io = implied(p.x.o)!, iu = implied(p.y.u)!, R = []; for (let i = Math.floor(p.x.l) + 1; i < p.y.l; i++) R.push(i); return <tr key={p.r.g + p.r.p + p.r.m + p.x.b + p.y.b} className="h"><td><Who r={p.r} d={d} l={l} /></td><td className="mut">{marketName(l, p.r.m, true)}</td>{([['over', p.x, p.x.o], ['under', p.y, p.y.u]] as const).map(([s, b, o]) => <td key={s}><Price show="line" leg={propLeg(l, p.r, pl, g, s, { b: b.b, l: b.l, a: o })} /></td>)}{mid && <><td className="b">{R.length > 3 ? `${R[0]} to ${R.at(-1)}` : R.join(', ')}</td><td>{p.in} of {p.n}</td></>}<td className={p.cost < 0 ? 'good b' : 'mut'}>{p.cost < 0 ? `profit ${pct(1 / (1 + p.cost) - 1, 1)}` : mid ? `−${pct(p.cost / (1 + p.cost), 1)}` : pct(p.cost, 1)}</td>{mid && <td className="mut">{p.cost > 0 ? pct(p.cost, 1) : 'never'}</td>}<td className="mut">{Math.round((100 * io) / (io + iu))} / {Math.round((100 * iu) / (io + iu))}</td></tr>; })}</tbody></table></div>;
}
function GameLines({ l }: { l: League }) {
  const { d } = useApi(`slate/${l}?d=`);
  if (!d) return <Load h={300} />;
  const a = d.games.filter((g: any) => g.odds?.close || g.lad?.length);
  if (!a.length) return <div className="card"><Empty t="No game lines right now" /></div>;
  const rows = a.map((g: any) => {
    const c = g.odds?.close ?? g.odds?.open, bk = g.odds?.book ?? null;
    const sp = bookMainLines(c, bk, g.lad ?? [], 'margin'), tot = bookMainLines(c, bk, g.lad ?? [], 'total');
    return { g, c, sp, tot, books: [...new Set<string>([...sp.map((x) => x.b), ...tot.map((x) => x.b)])] };
  });
  const present = new Set<string>(rows.flatMap((x: any) => x.books as string[]));
  const books = [...BOOK_ORDER.filter((b) => present.has(b)), ...[...present].filter((b) => !(BOOK_ORDER as readonly string[]).includes(b))];
  return <div className="stack">{rows.map(({ g, c, sp, tot, books: gb }: any) => {
    const canBet = g.state !== 'post', op = g.odds?.open;
    const spHome = (m: any) => -m.l || 0;
    const bestSpAway = Math.max(...sp.map((m: any) => money(m.u)), 0), bestSpHome = Math.max(...sp.map((m: any) => money(m.o)), 0);
    const bestAwayLine = Math.max(...sp.map((m: any) => m.l)), bestHomeLine = Math.max(...sp.map((m: any) => spHome(m)));
    const bestTotO = Math.max(...tot.map((m: any) => money(m.o)), 0), bestTotU = Math.max(...tot.map((m: any) => money(m.u)), 0);
    const loTot = Math.min(...tot.map((m: any) => m.l)), hiTot = Math.max(...tot.map((m: any) => m.l));
    const mk = (k: 'spread' | 'ml' | 'total', side: any, sub: string, ln: number | null, od: number | null, book: string | null) =>
      canBet && od != null ? <Price leg={{ g: g.id, league: l, start: g.start, kind: k, side, line: ln, odds: od, book, label: `${g.away} at ${g.home}`, sub }} /> : <span className="dim">{fmt(od)}</span>;
    const isTop = (m: any, side: 'away' | 'home') => sp.length > 1 && (side === 'away' ? (Math.max(...sp.map((x: any) => x.l)) !== Math.min(...sp.map((x: any) => x.l)) ? m.l === bestAwayLine : money(m.u) === bestSpAway) : (Math.max(...sp.map((x: any) => spHome(x))) !== Math.min(...sp.map((x: any) => spHome(x))) ? spHome(m) === bestHomeLine : money(m.o) === bestSpHome));
    const isTopT = (m: any, side: 'over' | 'under') => tot.length > 1 && (hiTot > loTot ? (side === 'over' ? m.l === loTot : m.l === hiTot) : money(side === 'over' ? m.o : m.u) === (side === 'over' ? bestTotO : bestTotU));
    return <section key={g.id} className="card tw glcard">
      <div className="t">
        <A to={gLink(g.id)} className="row" style={{ gap: 10 }}>
          <Logo l={l} t={g.away} s={24} /><b>{team(l, g.away).nick}</b>
          <span className="dim sm">at</span>
          <Logo l={l} t={g.home} s={24} /><b>{team(l, g.home).nick}</b>
          <span className="xs dim">{g.state === 'pre' ? (l === 'NFL' ? when(g.start) : time(g.start)) : g.detail}</span>
        </A>
        <div className="row wrap" style={{ gap: 10 }}>
          {gb.length > 0 && <BookStack books={gb} />}
          {op && <span className="xs dim">Opened {spread(op.spread)}, {op.total ?? '–'}</span>}
          {g.proj && <span className="xs mut">Our score {g.proj.away}–{g.proj.home}</span>}
        </div>
      </div>
      <table>
        <thead><tr><th>Side</th><th>Moneyline</th>{books.map((b: string) => <th key={b} colSpan={2} style={{ borderLeft: '1px solid var(--ln)', textAlign: 'center' }}><Book b={b} name s={16} /></th>)}</tr></thead>
        <tbody>
          {(['away', 'home'] as const).map((s) => {
            const h = s === 'home', ml = h ? c?.mh : c?.ma;
            return <tr key={s} className="h">
              <td><span className="row" style={{ gap: 7 }}><Logo l={l} t={g[s]} s={20} /><b>{g[s]}</b><span className="xs dim">spread</span></span></td>
              <td>{mk('ml', s, `${g[s]} to win`, null, ml ?? null, g.odds?.book ?? null)}</td>
              {books.map((b: string) => {
                const m = sp.find((x: any) => x.b === b);
                if (!m) return <td key={b} colSpan={2} className="dim c" style={{ borderLeft: '1px solid var(--ln2)' }}>–</td>;
                const ln = h ? spHome(m) : m.l, od = h ? m.o : m.u, top = isTop(m, s);
                return [<td key={b + 'l'} className="r" style={{ borderLeft: '1px solid var(--ln2)' }}><b className={top ? 'good' : ''}>{spread(ln)}</b></td>, <td key={b + 'p'} style={{ paddingInline: 4 }}>{od != null ? <span className={top ? 'bestp' : undefined}>{mk('spread', s, `${g[s]} ${spread(ln)}`, ln, od, null)}</span> : '–'}</td>];
              })}
            </tr>;
          })}
          {(['over', 'under'] as const).map((s) => <tr key={s} className="h">
            <td><b className="mut">{s === 'over' ? 'Over' : 'Under'}</b> <span className="xs dim">total</span></td>
            <td className="dim">–</td>
            {books.map((b: string) => {
              const m = tot.find((x: any) => x.b === b);
              if (!m) return <td key={b} colSpan={2} className="dim c" style={{ borderLeft: '1px solid var(--ln2)' }}>–</td>;
              const od = s === 'over' ? m.o : m.u, top = isTopT(m, s);
              return [<td key={b + 'l'} className="r" style={{ borderLeft: '1px solid var(--ln2)' }}><b className={top ? 'good' : ''}>{s === 'over' ? 'O' : 'U'} {m.l}</b></td>, <td key={b + 'p'} style={{ paddingInline: 4 }}>{od != null ? <span className={top ? 'bestp' : undefined}>{mk('total', s, `${s === 'over' ? 'Over' : 'Under'} ${m.l}`, m.l, od, null)}</span> : '–'}</td>];
            })}
          </tr>)}
        </tbody>
      </table>
    </section>;
  })}<p className="xs dim">Every bookmaker offering each game is shown side by side. Green outlines mark the best line or price. Live games display pre-game lines — adjust prices in your slip if needed.</p></div>;
}
