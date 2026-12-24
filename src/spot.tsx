/** One zone in detail: the player's numbers there beside what the next defense gives up, and the list of all zones to pick from. */
import type { ReactNode } from 'react';
import { ALLOW_POS, lean } from '../shared/allow.ts';
import type { League } from '../shared/markets.ts';
import { logo, num, pct, team } from './lib.ts';
import { Card, Face, RankChip, Seg } from './ui.tsx';

/** What a defense allows by zone, for everyone or for one position. Zone 6 is the paint and mid-range together. */
export interface Allowed { n: number; an: number; of: number; z: number[]; az: number[]; rk: Record<string, number[] | undefined>; lg: { n: number; an: number; z: number[]; az: number[] } }
export interface SpotRow { k: string; me: number | null; last?: number | null; opp?: number | null; lg?: number | null; rk?: number | null; pct?: boolean; main?: boolean; /** Decimals, one unless said. */ dp?: number }
const f = (x: number | null | undefined, p?: boolean, dp = 1) => (x == null || !Number.isFinite(x) ? '–' : p ? pct(x, 1) : num(Math.round(x * 10 ** dp) / 10 ** dp, dp));
/** A ring filled to a share, with a tick at the league average. */
function Ring({ v, lg, c }: { v: number | null; lg?: number | null; c: string }) {
  const R = 25, L = 2 * Math.PI * R, a = ((lg ?? 0) * 360 - 90) * (Math.PI / 180);
  return <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r={R} fill="none" stroke="var(--sf3)" strokeWidth="8" />{v ? <circle cx="32" cy="32" r={R} fill="none" stroke={c} strokeWidth="8" strokeDasharray={`${Math.min(1, v) * L} ${L}`} transform="rotate(-90 32 32)" /> : null}{lg ? <path d={`M${32 + 19 * Math.cos(a)},${32 + 19 * Math.sin(a)}L${32 + 31 * Math.cos(a)},${32 + 31 * Math.sin(a)}`} stroke="var(--ink)" strokeWidth="2.200" /> : null}</svg>;
}
export interface Dial { n: string; v: number | null; sub: string }
/** `who` is set when the defense can be read against one position only. */
export function SpotCard({ d, title, picks, sel, on, head, say, me, opp, lg, rows, last, who, setWho, children, grid }: { grid?: boolean; d: any; title: string; picks: [number, string][]; sel: number; on: (i: number) => void; head?: ReactNode; say: ReactNode; me: Dial; opp: Dial | null; lg: number | null; rows: SpotRow[]; last: string | null; who: string; setWho: (x: string) => void; children: ReactNode }) {
  const P = d.player, l = P.league as League, O = d.opp ? team(l, d.opp) : null, pos = Object.keys(d.zones.vs ?? {}).find((x) => x !== 'ALL' && (l === 'NFL' || ALLOW_POS.NBA.includes(x))), nm = P.name.split(' ').slice(1).join(' ') || P.name;
  return <Card t={title} w="w6 fillh" className="noflip zspot" r={head}>
    <div className={`spk ${grid ? 'g3x' : ''}`} role="group" aria-label="Zone">{picks.map(([i, n]) => <button key={i} aria-pressed={i === sel} onClick={() => on(i)}>{n}</button>)}</div>
    <p className="sps">{say}</p>
    <div className={`spv${opp ? '' : ' one'}`}><div><Face id={P.id} name={P.name} s={38} /><div className="gr"><span className="xs mut">{nm} {me.n}</span><b>{f(me.v, true)}</b><span className="xs dim">{me.sub}</span></div><Ring v={me.v} lg={lg} c="var(--ac)" /></div>
      {opp && O && <div><img src={logo(l, d.opp)} width={38} height={38} alt="" /><div className="gr"><span className="xs mut">{O.nick} {opp.n}</span><b>{f(opp.v, true)}</b><span className="xs dim">{opp.sub}</span></div><Ring v={opp.v} lg={lg} c="var(--c1)" /></div>}</div>
    {opp && pos && <div className="row sp spw"><span className="sm mut">{O?.nick} allow, counting</span><Seg label="Players counted" v={who} on={setWho} o={[['ALL', 'Every player'], [pos, `${pos}s only`]]} /></div>}
    <div className="spt"><table className="tight"><thead><tr><th>A game</th><th>{nm}</th>{last && <th>{last}</th>}{opp && <><th>{d.opp} allows</th><th className="lgc">League</th><th title="1 allows the least">Rank</th></>}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.k} className={r.main ? 'me' : ''}><td>{r.k}</td><td><b>{f(r.me, r.pct, r.dp)}</b></td>{last && <td className="mut">{f(r.last, r.pct, r.dp)}</td>}{opp && <><td><b>{f(r.opp, r.pct, r.dp)}</b></td><td className="mut lgc">{f(r.lg, r.pct, r.dp)}</td><td><RankChip r={r.rk} of={d.zones.vs?.[who]?.of} /></td></>}</tr>)}</tbody></table></div>
    {children}</Card>;
}
export const softness = (r: number | null | undefined, of = 30) => { const x = lean(r, of); return x == null ? '' : x > 0 ? 'a soft spot' : x < 0 ? 'a tough spot' : 'about average'; };
/** Every zone in one list, under the court. A row opens that zone in the card beside it. */
export function ZoneTable({ cols, rows, sel, on, foot }: { cols: ReactNode[]; rows: { i: number; n: string; c: ReactNode[]; thin?: boolean }[]; sel: number; on: (i: number) => void; foot: ReactNode }) {
  return <div className="zall"><table className="tight ztab"><thead><tr>{cols.map((c, i) => <th key={i}>{c}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r.i} aria-selected={r.i === sel} className={r.thin ? 'thin' : ''} onClick={() => on(r.i)}><td><button onClick={(e) => { e.stopPropagation(); on(r.i); }}>{r.n}</button></td>{r.c.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody></table><p className="xs dim">{foot}</p></div>;
}
