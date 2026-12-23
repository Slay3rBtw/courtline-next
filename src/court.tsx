/** The shooting chart: six flat zones on a half court, read four ways. */
import { useMemo, useState } from 'react';
import { zoneOf } from '../shared/court.ts';
import type { League } from '../shared/markets.ts';
import { boot, num, pct, seasonName, team, useApi } from './lib.ts';
import { Card, Empty, Fail, KV, Load, Seg, tip } from './ui.tsx';

export const ZN = ['At the rim', 'Paint', 'Mid-range', 'Left corner 3', 'Right corner 3', 'Above the break 3'];
export const TY = ['Dunk', 'Layup', 'Floater', 'Hook', 'Pull-up', 'Step-back', 'Fadeaway', 'Tip or putback', 'Jump shot'];
/** Hot for better, cold for worse, plain in between. x runs from -1 to 1. Safe for colour-blind readers. */
export const heat = (x: number | null, base = 'var(--even)') => (x == null || Math.abs(x) < 0.08 ? base : `color-mix(in srgb, var(--${x > 0 ? 'hot' : 'cold'}) ${Math.round(24 + Math.min(1, Math.abs(x)) * 76)}%, ${base})`);
/** Five flat steps from tough to soft. Follows the reader's own over and under colours. */
const STEP = ['var(--z1)', 'var(--z2)', 'var(--z3)', 'var(--z4)', 'var(--z5)'];
const step = (x: number | null) => (x == null ? 'var(--z0)' : STEP[Math.max(0, Math.min(4, Math.round((x + 1) * 2)))]);
const RIM = 5.25, H = 37, Y = (v: number) => v + RIM;
/** Real court feet, basket at the top. Back to front, so each shape can simply sit on the one before it. */
const ARC = 'M3,0V14.2A23.75,23.75 0 0 0 47,14.2V0Z', PAINT = 'M17,0H33V19.25H17Z', CUP = 'M20,0V5.25A5,5 0 0 0 30,5.25V0Z';
const SHAPE: [number, string][] = [[5, `M0,0H50V${H}H0Z`], [3, 'M0,0H3V14.2H0Z'], [4, 'M47,0H50V14.2H47Z'], [2, ARC], [1, PAINT], [0, CUP]];
const AT = [[25, 4.7], [25, 14.6], [25, 24], [2.4, 6.6], [47.6, 6.6], [25, 33.2]];
const total = (z: number[]) => Math.max(1, z.reduce((a, x, i) => a + (i % 2 ? x : 0), 0));
function Chip({ x, y, a, b, dim }: { x: number; y: number; a: string; b?: string; dim?: boolean }) {
  const w = b ? 9.8 : 5.6; return <g transform={`translate(${x},${y})`} pointerEvents="none" opacity={dim ? 0.3 : 1}><rect x={-w / 2} y="-1.6" width={w} height="3.2" rx=".75" fill="#fff" /><text x={b ? -w / 4 : 0} y=".68" fontSize="1.9" fontWeight="750" textAnchor="middle" fill="#0b0f18">{a}</text>{b && <><path d="M0,-1V1" stroke="#0b0f18" strokeOpacity=".25" strokeWidth=".14" /><text x={w / 4} y=".68" fontSize="1.9" fontWeight="750" textAnchor="middle" fill="#0b0f18">{b}</text></>}</g>;
}
export type Read = 'me' | 'vs' | 'def';
/** Six solid zones. `me` is the shooter against the league, `vs` is where they shoot over how the defense ranks there, `def` is what the defense allows. */
export function ZoneCourt({ z, lg, opp, name, rk, read, of = 30, label, on, pick }: { z: number[]; lg: number[]; opp?: { z: number[]; rk: { z: number[] } } | null; name?: string; rk?: number[]; read?: Read; of?: number; label: string; on?: number | null; pick?: (i: number) => void }) {
  const mode: Read = opp ? read ?? 'vs' : 'me', tot = total(z), Q = AT.map((_, i) => { const m = z[i * 2], a = z[i * 2 + 1], q = a ? m / a : null, l = lg[i * 2] / Math.max(1, lg[i * 2 + 1]), oq = opp ? opp.z[i * 2] / Math.max(1, opp.z[i * 2 + 1]) : null; return { m, a, q, l, oq, c: mode === 'me' ? step(q == null || a < 5 ? null : (q - l) / 0.09) : step((opp!.rk.z[i] - (of + 1) / 2) / ((of - 1) / 2)) }; });
  const txt = (x: (typeof Q)[number], i: number): [string, string] => (mode === 'me' ? [pct(x.q), rk ? `#${rk[i]}` : pct(x.a / tot)] : mode === 'vs' ? [pct(x.a / tot), `#${opp!.rk.z[i]}`] : [pct(x.oq), `#${opp!.rk.z[i]}`]);
  return <svg className="court" viewBox={`-3.4 -.4 56.8 ${H + 0.8}`} role="img" aria-label={label} onPointerLeave={() => tip(null)}><defs><clipPath id="crt"><rect width="50" height={H} rx="1.1" /></clipPath></defs>
    <g clipPath="url(#crt)" stroke="var(--gap-line)" strokeWidth=".42" strokeLinejoin="round">{SHAPE.map(([i, p]) => { const x = Q[i], off = on != null && on !== i; return <path key={i} d={p} fill={off ? `color-mix(in srgb, ${x.c} 26%, var(--sf2))` : x.c} style={{ cursor: pick ? 'pointer' : undefined, transition: 'fill .15s' }} onClick={() => pick?.(i)} onPointerMove={(e) => tip(e, <><b>{ZN[i]}</b><KV k="Made" v={`${x.m} of ${x.a}`} /><KV k="Accuracy" v={pct(x.q, 1)} /><KV k="League" v={pct(x.l, 1)} /><KV k="Share of shots" v={pct(x.a / tot)} />{rk && <KV k="Rank" v={`${rk[i]} of ${of}`} />}{opp && <><KV k={`${name} allow`} v={pct(x.oq, 1)} /><KV k="Defense rank" v={`${opp.rk.z[i]} of ${of}`} /></>}</>)} />; })}</g>
    {Q.map((x, i) => { const [a, b] = txt(x, i); return <Chip key={i} x={AT[i][0]} y={AT[i][1]} a={a} b={b} dim={on != null && on !== i} />; })}</svg>;
}
/** What the five colours mean. */
export const ZoneKey = ({ a, b }: { a: string; b: string }) => <span className="scale"><span>{a}</span>{STEP.map((c) => <i key={c} style={{ background: c }} />)}<span>{b}</span></span>;
/** Spots are recorded to the nearest foot, so shots from the same foot are nudged apart inside it. */
const spread = (i: number, k: number) => ((Math.sin(i * 12.9898 * k + k * 78.233) * 43758.5453) % 1) * 0.45;
/** Every shot as a dot on a bare court. */
export function ShotDots({ d, label }: { d: number[][]; label: string }) {
  return <svg className="court" viewBox={`-3.4 -.4 56.8 ${H + 0.8}`} role="img" aria-label={label} onPointerLeave={() => tip(null)}><rect width="50" height={H} rx="1.1" fill="var(--sf2)" /><g fill="none" stroke="var(--ink3)" strokeOpacity=".7" strokeWidth=".22"><path d="M3,0V14.2A23.75,23.75 0 0 0 47,14.2V0" /><path d="M17,0V19.25H33V0" /><path d="M20,0V5.25A5,5 0 0 0 30,5.25V0" /></g>
    {[...d].sort((a, b) => a[2] - b[2]).map((s, i) => <circle key={i} cx={s[0] + spread(i, 1)} cy={Y(s[1] + spread(i, 2))} r={d.length > 500 ? 0.38 : 0.48} fill={s[2] ? 'var(--hit)' : 'var(--miss)'} fillOpacity={s[2] ? 1 : 0.55} onPointerMove={(e) => tip(e, <><b>{s[2] ? 'Made' : 'Missed'} {s[3]}-pointer</b><KV k="Type" v={TY[s[5]] ?? 'Jump shot'} /><KV k="From" v={`${Math.round(Math.hypot(s[0] - 25, s[1]))} feet`} /><KV k="Period" v={s[4] > 4 ? 'OT' : `Q${s[4]}`} /><KV k="Date" v={when(s[6])} /></>)} />)}</svg>;
}
/** Shots counted into the six zones, as made and tried pairs. */
export const toZones = (d: number[][]) => { const o = new Array(12).fill(0) as number[]; for (const x of d) { const k = zoneOf(x[0], x[1], x[3] === 3); o[k * 2] += x[2] ? 1 : 0; o[k * 2 + 1]++; } return o; };
const when = (t: number) => new Date(t * 1000).toLocaleDateString([], { month: 'short', day: 'numeric' });
/** One bar split by distance: width is how often, colour is how well. */
function Dist({ d, lg }: { d: number[][]; lg: number[] }) {
  const R = ([[0, 4, 'Rim'], [4, 14, '4 to 14 ft'], [14, 22, '14 to 22 ft'], [22, 60, '22+ ft']] as [number, number, string][]).map(([a, b, n]) => { const s = d.filter((x) => { const f = Math.hypot(x[0] - 25, x[1]); return f >= a && f < b; }), e = s.reduce((q, x) => { const z = zoneOf(x[0], x[1], x[3] === 3); return q + lg[z * 2] / Math.max(1, lg[z * 2 + 1]); }, 0); return { n, a: s.length, m: s.filter((x) => x[2]).length, e: s.length ? e / s.length : 0 }; }).filter((x) => x.a);
  return <div className="dist" style={{ gridTemplateColumns: R.map((x) => `minmax(74px,${x.a}fr)`).join(' ') }}>{R.map((x) => <div key={x.n} title={`${x.m} of ${x.a}, league ${pct(x.e)}`}><span>{x.n}</span><i style={{ background: step(x.a < 5 ? null : (x.m / x.a - x.e) / 0.09) }}><b>{pct(x.a / d.length)}</b></i><span>{pct(x.m / x.a)} made</span></div>)}</div>;
}
type Mode = Read | 'dots';
/** The full card on a player page. */
export function ShotCard({ d, id }: { d: any; id: string }) {
  const z = d.zones, l: League = 'NBA', opp = d.opp ? team(l, d.opp) : null, [mode0, setMode] = useState<Mode>('vs'), mode: Mode = !z.opp && (mode0 === 'vs' || mode0 === 'def') ? 'me' : mode0, [sn, setSn] = useState<number>(d.season), [n, setN] = useState('all'), [q, setQ] = useState('all'), [t, setT] = useState('all'), [spot, setSpot] = useState<number | null>(null), s = useApi<number[][]>(`shots/${id}/${sn}`);
  const base = useMemo(() => { const days = [...new Set((s.d ?? []).map((x) => x[6]))].sort((a, b) => a - b), keep = new Set(n === 'all' ? days : days.slice(-Number(n))); return (s.d ?? []).filter((x) => keep.has(x[6]) && x[1] < H - RIM && (q === 'all' || (q === 'ot' ? x[4] > 4 : q === 'h1' ? x[4] < 3 : q === 'h2' ? x[4] > 2 && x[4] < 5 : x[4] === Number(q))) && (t === 'all' || (t === '8' ? x[5] === 8 || TY[x[5]] == null : x[5] === Number(t)))); }, [s.d, n, q, t]);
  const a = useMemo(() => (spot == null ? base : base.filter((x) => zoneOf(x[0], x[1], x[3] === 3) === spot)), [base, spot]), Z = useMemo(() => toZones(base), [base]), tot = total(Z);
  const mk = a.filter((x) => x[2]), m3 = mk.filter((x) => x[3] === 3).length, games = new Set(base.map((x) => x[6])).size, types = [...new Set((s.d ?? []).map((x) => (TY[x[5]] ? x[5] : 8)))].sort((x, y) => x - y), dirty = n !== 'all' || q !== 'all' || t !== 'all' || spot != null, S = (lab: string, val: string, on: (x: string) => void, o: [string, string][]) => <select aria-label={lab} value={val} onChange={(e) => on(e.target.value)}>{o.map(([k, x]) => <option key={k} value={k}>{x}</option>)}</select>, tap = (i: number) => setSpot(spot === i ? null : i);
  const HELP: Record<Mode, string> = { vs: `Share of shots from each zone, then where the ${opp?.nick} rank at defending it. #30 is the easiest to score on.`, me: 'Accuracy in each zone, then its share of the shots. Green beats the league average from there.', def: `What the ${opp?.nick} allow from each zone, and their rank. #30 is the easiest to score on.`, dots: 'Every shot. Green went in, red missed.' };
  return <Card t="Shooting zones" w="w12" className="noflip shotc" r={<Seg label="View" v={mode} on={setMode} o={[['me', d.player.name.split(' ').slice(1).join(' ') || 'Player'], ...(z.opp ? [['vs', 'Matchup'], ['def', `${opp!.nick} defense`]] as const : []), ['dots', 'Every shot']] as [Mode, string][]} />}>
    <div className="shotf">{S('Season', String(sn), (x) => setSn(Number(x)), boot.seasons.NBA.map((x) => [String(x), seasonName(l, x)]))}{S('Games', n, setN, [['all', 'All games'], ['5', 'Last 5 games'], ['10', 'Last 10 games'], ['20', 'Last 20 games']])}{S('Period', q, setQ, [['all', 'Whole game'], ['h1', '1st half'], ['h2', '2nd half'], ['1', '1st quarter'], ['2', '2nd quarter'], ['3', '3rd quarter'], ['4', '4th quarter'], ['ot', 'Overtime']])}{S('Shot type', t, setT, [['all', 'All shot types'], ...types.map((x) => [String(x), TY[x]] as [string, string])])}{dirty && <button className="u sm mut" onClick={() => { setN('all'); setQ('all'); setT('all'); setSpot(null); }}>Reset</button>}</div>
    {s.err ? <Fail e={s.err} retry={s.retry} /> : !s.d ? <div className="pad"><Load h={420} /></div> : !base.length ? <Empty t="No shots match" /> : <div className="shotg"><div className="crtw">
      {mode === 'dots' ? <ShotDots d={a} label={`${a.length} shots, ${mk.length} made`} /> : <ZoneCourt z={Z} lg={z.lg.z} opp={mode === 'me' ? null : z.opp} read={mode} name={opp?.nick} on={spot} pick={tap} label={`Shooting zones for ${d.player.name}`} />}
      <div className="row sp wrap leg2"><span>{HELP[mode]}</span>{mode !== 'dots' && <ZoneKey a={mode === 'me' ? 'Cold' : 'Tough'} b={mode === 'me' ? 'Hot' : 'Soft'} />}</div></div>
      <aside><div className="st4">{([['Made', `${mk.length}/${a.length}`], ['Accuracy', pct(mk.length / Math.max(1, a.length), 1)], ['Effective FG%', pct((mk.length + 0.5 * m3) / Math.max(1, a.length), 1)], ['Shots per game', num(a.length / Math.max(1, games))]] as const).map(([k, x]) => <div key={k}><span>{k}</span><b>{x}</b></div>)}</div>
        <table className="tight ztab"><thead><tr><th>Zone</th><th>Shots</th><th>FG%</th><th>League</th>{z.opp && <th>{d.opp} rank</th>}</tr></thead><tbody>{ZN.map((nm, i) => ({ nm, i, m: Z[i * 2], a: Z[i * 2 + 1] })).sort((x, y) => y.a - x.a).map((x) => { const p = x.a ? x.m / x.a : null, g = z.lg.z[x.i * 2] / z.lg.z[x.i * 2 + 1]; return <tr key={x.i} className="h" aria-selected={spot === x.i} onClick={() => tap(x.i)}><td><button aria-pressed={spot === x.i}>{x.nm}</button></td><td>{pct(x.a / tot)}</td><td><b className={p == null || x.a < 5 ? 'mut' : p > g ? 'good' : 'bad'}>{pct(p)}</b></td><td className="mut">{pct(g)}</td>{z.opp && <td><b className="zr" style={{ background: step((z.opp.rk.z[x.i] - 15.5) / 14.5) }}>#{z.opp.rk.z[x.i]}</b></td>}</tr>; })}</tbody></table>
        <h3>By distance</h3><Dist d={a} lg={z.lg.z} /></aside></div>}</Card>;
}
