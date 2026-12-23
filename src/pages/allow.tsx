/** What the next opponent gives up on the chosen prop: by position, by period, over any stretch of the season. */
import { Shield, ShieldAlert, ShieldPlus } from 'lucide-react';
import { useState } from 'react';
import { ALLOW_POS, allowRows, lean, RATE } from '../../shared/allow.ts';
import { marketName, splitKey, type League } from '../../shared/markets.ts';
import { day, num, seasonName, sgn, team, useApi } from '../lib.ts';
import { A, Card, Face, Fail, gLink, Load, pLink, Seg, tip } from '../ui.tsx';

const MARK = { 1: [ShieldPlus, 'Favorable', 'fav'], 0: [Shield, 'Neutral', 'neu'], [-1]: [ShieldAlert, 'Unfavorable', 'unf'] } as const;
const Mark = ({ x }: { x: -1 | 0 | 1 }) => { const [I, t, c] = MARK[x]; return <I size={15} strokeWidth={2.4} className={`mk3 ${c}`} aria-label={t} />; };
const PER: Record<string, string> = { q1: '1st quarter', h1: '1st half', h2: '2nd half' };
const label = (l: League, k: string) => { const { period, base } = splitKey(k); return PER[period] ?? RATE[base]?.n ?? (base === 'atd' ? 'Touchdowns' : marketName(l, base)); };
interface Row { g: string; t: number; h: number; p: string; n: string; tm: string; pos: string; st: number; min: number | null; s: Record<string, number>; c: Record<string, number> }

export function KeyDefense({ l, opp, pos, base, side, home }: { l: League; opp: string | null; pos: string; base: string; side: 'over' | 'under'; home: boolean | null }) {
  const mk = base === 'dd' || base === 'td' ? 'pra' : base, rows = allowRows(l, mk), { d, err, retry } = useApi(opp && rows.length ? `allow/${l}/${opp}` : null), P = ALLOW_POS[l], [tab, setTab] = useState(P.includes(pos) ? pos : 'ALL'), [win, setWin] = useState('all'), [who, setWho] = useState<'s' | 'e'>('s');
  if (!opp || !rows.length) return null;
  const O = team(l, opp), t = `Key ${opp} ${marketName(l, mk).replace(/^[A-Z](?=[a-z]+( |$)(?!\+))/, (x) => x.toLowerCase())} defense`;
  if (err && !d) return <Card t={t} w="w12"><Fail e={err} retry={retry} /></Card>;
  if (!d) return <Card t={t} w="w12"><div className="pad"><Load h={240} /></div></Card>;
  const read = l === 'NBA' && tab !== 'ALL' ? who : 'e', id = `${tab}|${read}`, C = d.d[win]?.[id] ?? [], L = d.lg[win]?.[id] ?? [], N = d.of[win]?.[id] ?? [], at = (k: string) => d.keys.indexOf(k), so = side === 'under' ? -1 : 1, venue = home == null ? null : home ? 'away' : 'home';
  const useful = rows.map(([g, k]) => [g, k.filter((x) => C[at(x)] && (L[at(x)] ?? 0) > 0)] as const).filter((x) => x[1].length), rec = d.overs[tab]?.[mk] as [number, number, number] | undefined, tot = rec ? rec[0] + rec[1] + rec[2] : 0, up = rec && tot ? Math.round((100 * rec[0]) / tot) : 0, dn = rec && tot ? (rec[2] ? Math.round((100 * rec[1]) / tot) : 100 - up) : 0;
  const val = (r: Row) => r.s[mk] ?? 0, pool = (d.recent as Row[]).filter((r) => (tab === 'ALL' || r.pos === tab) && (read === 'e' || r.st)), list = (tab === 'ALL' ? [...pool.reduce((m, r) => { const b = m.get(r.g); if (!b || val(r) > val(b)) m.set(r.g, r); return m; }, new Map<string, Row>()).values()] : pool.filter((r) => l === 'NBA' || val(r) > 0 || r.c[mk] != null).sort((a, b) => b.t - a.t || val(b) - val(a))).slice(0, 8);
  const what = tab === 'ALL' ? 'the whole team, per game' : read === 's' ? `one starting ${tab}, per game` : `every ${tab} added up, per game`;
  return <Card t={t} w="w12" className="noflip kd" r={<Seg label="Games counted" v={win} on={setWin} o={[['all', 'Season'], ...d.last.map((n: number) => [`l${n}`, `Last ${n}`]), ...(venue ? [[venue, venue === 'home' ? 'At home' : 'On the road']] : [])] as [string, string][]} />}>
    <div className="tabs kdt" role="tablist" aria-label="Position">{['ALL', ...P].map((p) => <button key={p} role="tab" aria-selected={p === tab} onClick={() => setTab(p)}>{p === 'ALL' ? 'Overall' : `vs ${p}`}</button>)}</div>
    <div className="kdg"><div>
      <div className="row sp wrap kdh"><span className="sm mut">Allowed to {what}, over {d.n[win]} games</span>{l === 'NBA' && tab !== 'ALL' && <Seg label="Players counted" v={who} on={setWho} o={[['s', 'Starters'], ['e', 'Everyone']]} />}</div>
      <table className="tight kdn"><thead><tr><th>Stat allowed</th><th>Avg</th><th>League</th><th title="Their average minus the league average">+/−</th><th title="1 allows the least">Rank</th></tr></thead>
        {useful.map(([g, ks]) => <tbody key={g}><tr className="gh"><th colSpan={5} scope="rowgroup">{g}</th></tr>{ks.map((k) => { const i = at(k), [v, r, n] = C[i], x = lean(r, N[i]), q = RATE[splitKey(k).base]?.pct ? '%' : '', gap = v - L[i]; return <tr key={k} className={k === mk ? 'me' : ''}><td>{label(l, k)}</td><td><b>{num(v, 1)}{q}</b></td><td className="mut">{num(L[i], 1)}{q}</td><td className="mut">{Math.abs(gap) < 0.05 ? '0' : sgn(gap, 1)}</td><td title={r ? `${r} of ${N[i]}, where 1 allows the least` : `Only ${n} so far, too few to rank`}><span className="rkm">{r ?? '–'}{x != null && <Mark x={(x * so) as -1 | 0 | 1} />}</span></td></tr>; })}</tbody>)}</table></div>
      <aside>
        {rec && tot > 0 && <div className="kdo"><div className="row sp"><b>{tab === 'ALL' ? 'All props' : `${tab} props`} against {O.nick}</b><span className="sm mut">{seasonName(l, d.season)}</span></div><div className="bar2" role="img" aria-label={`${rec[0]} overs, ${rec[1]} unders`}><i style={{ flex: rec[0] || 0.001 }} /><u style={{ flex: rec[1] || 0.001 }} /></div><div className="row sp sm"><span><b>{rec[0]}</b> over ({up}%)</span><span>{rec[2] > 0 && <span className="dim">{rec[2]} push · </span>}<b>{rec[1]}</b> under ({dn}%)</span></div><span className="xs dim">{marketName(l, mk)} against the closing line</span></div>}
        <h3>{tab === 'ALL' ? 'Best against them, each game' : `Last ${read === 's' ? 'starting ' : ''}${tab}s to face them`}</h3>
        {list.length ? <div className="kdl">{list.map((r) => { const v = val(r), c = r.c[mk]; return <div key={r.g + r.p} onPointerMove={(e) => tip(e, <><b>{r.n}, {day(r.t, { month: 'short', day: 'numeric' })}</b>{rows[0][1].map((k) => <div key={k} className="row sp" style={{ gap: 16 }}><span>{label(l, k)}</span><b>{num(r.s[k] ?? 0)}</b></div>)}</>)} onPointerLeave={() => tip(null)}><Face id={r.p} name={r.n} s={30} /><span className="el gr"><A to={pLink(r.p, mk)} className="b">{r.n}</A><A to={gLink(r.g)} className="xs dim">{day(r.t, { month: 'short', day: 'numeric' })} · {r.tm}{r.min != null ? ` · ${r.min}${l === 'NBA' ? ' min' : '% of snaps'}` : ''}</A></span><b className="v">{num(v)}</b><span className={`xs ln3 ${c == null || v === c ? 'dim' : v > c ? 'good' : 'bad'}`}>{c == null ? 'no line' : `${v > c ? 'over' : v < c ? 'under' : 'push'} ${c}`}</span></div>; })}</div> : <p className="sm dim">Nobody at this position has faced them lately.</p>}
      </aside></div>
    <div className="zfoot kdf"><span className="row wrap" style={{ gap: '4px 14px' }}><span>For the {side}:</span>{([1, 0, -1] as const).map((x) => <span key={x} className="row" style={{ gap: 5 }}><Mark x={x} />{MARK[x][1]}</span>)}</span><span>Rank 1 allows the least. Players count at their depth chart position.</span></div></Card>;
}
