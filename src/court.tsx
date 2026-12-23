/** The shooting chart: six flat zones on a half court, read four ways. */
import { useMemo, useState, type ReactNode } from 'react';
import { zoneOf } from '../shared/court.ts';
import { boot, num, pct, seasonName, team, useApi } from './lib.ts';
import { A, Card, Empty, Face, Fail, KV, Load, pLink, Seg, tip } from './ui.tsx';

export const ZN = ['At the rim', 'Paint', 'Mid-range', 'Left corner 3', 'Right corner 3', 'Above the break 3'];
export const TY = ['Dunk', 'Layup', 'Floater', 'Hook', 'Pull-up', 'Step-back', 'Fadeaway', 'Tip or putback', 'Jump shot'];
/** Hot for better, cold for worse, plain in between. x runs from -1 to 1. Safe for colour-blind readers. */
export const heat = (x: number | null, base = 'var(--even)') => (x == null || Math.abs(x) < 0.08 ? base : `color-mix(in srgb, var(--${x > 0 ? 'hot' : 'cold'}) ${Math.round(24 + Math.min(1, Math.abs(x)) * 76)}%, ${base})`);
/** Three flat colours: tough, average, soft. */
const STEP = ['var(--z1)', 'var(--z2)', 'var(--z3)'];
const step = (x: number | null) => (x == null ? 'var(--z0)' : STEP[x < -1 / 3 ? 0 : x > 1 / 3 ? 2 : 1]);
const RIM = 5.25, H = 37;
/** Real court feet, basket at the top. Back to front, so each shape can simply sit on the one before it. */
const ARC = 'M3,0V14.2A23.75,23.75 0 0 0 47,14.2V0Z', PAINT = 'M17,0H33V19.25H17Z', CUP = 'M20,0V5.25A5,5 0 0 0 30,5.25V0Z';
const SHAPE: [number, string][] = [[5, `M0,0H50V${H}H0Z`], [3, 'M0,0H3V14.2H0Z'], [4, 'M47,0H50V14.2H47Z'], [2, ARC], [1, PAINT], [0, CUP]];
const AT = [[25, 4.4], [25, 14.6], [25, 24], [1.1, 6.6], [48.9, 6.6], [25, 32.6]];
const total = (z: number[]) => Math.max(1, z.reduce((a, x, i) => a + (i % 2 ? x : 0), 0));
export interface Cell { c: string; a: string; b?: string; t: ReactNode }
/** A half court in flat colour with one plain label per zone. Paint and mid-range can be drawn as one zone. */
export function ZoneMap({ cells, label }: { cells: (Cell | null)[]; label: string }) {
  return <svg className="court" viewBox={`-5.6 -.3 61.2 ${H + 0.6}`} role="img" aria-label={label} onPointerLeave={() => tip(null)}><defs><clipPath id="crt"><rect width="50" height={H} rx=".9" /></clipPath></defs>
    <g clipPath="url(#crt)" stroke="var(--zl)" strokeWidth=".36" strokeLinejoin="round">{SHAPE.map(([i, p]) => { const x = cells[i]; return x && <path key={i} d={p} fill={x.c} onPointerMove={(e) => tip(e, <><b>{i === 2 && !cells[1] ? 'Paint and mid-range' : ZN[i]}</b>{x.t}</>)} />; })}</g>
    <g pointerEvents="none" textAnchor="middle" fontWeight="650" fontSize="2.25">{cells.map((x, i) => { if (!x) return null; const [cx, cy] = i === 2 && !cells[1] ? [25, 18] : AT[i], w = (t: string) => t.length * 1.32 + 1.5, a = w(x.a), b = x.b ? w(x.b) : 0, l = -(a + b) / 2; return <g key={i} transform={`translate(${cx},${cy})`}><rect x={l} y="-1.75" width={a + b} height="3.5" rx=".6" fill="#fff" stroke="var(--ln2)" strokeWidth=".12" /><g fill="#10141c"><text x={l + a / 2} y=".8">{x.a}</text>{x.b && <><path d={`M${l + a},-1.1V1.1`} stroke="#b9bfca" strokeWidth=".16" /><text x={l + a + b / 2} y=".8">{x.b}</text></>}</g></g>; })}</g></svg>;
}
export type Read = 'me' | 'vs' | 'def';
/** `me` is the shooter against the league, `vs` is where they shoot over how the defense ranks there, `def` is what the defense allows. */
export function ZoneCourt({ z, lg, opp, name, rk, read, of = 30, label }: { z: number[]; lg: number[]; opp?: { z: number[]; rk: { z: number[] } } | null; name?: string; rk?: number[]; read?: Read; of?: number; label: string }) {
  const mode: Read = opp ? read ?? 'vs' : 'me', tot = total(z);
  return <ZoneMap label={label} cells={AT.map((_, i): Cell => { const m = z[i * 2], a = z[i * 2 + 1], q = a ? m / a : null, l = lg[i * 2] / Math.max(1, lg[i * 2 + 1]), oq = opp ? opp.z[i * 2] / Math.max(1, opp.z[i * 2 + 1]) : null, r = opp?.rk.z[i], sh = pct(a / tot);
    return { c: mode !== 'me' ? byRank(r!, of) : rk ? byRank(of + 1 - rk[i], of) : step(q == null || a < 5 ? null : (q - l) / 0.09), a: mode === 'def' ? `#${r}` : sh, b: mode === 'vs' ? `#${r}` : mode === 'me' && rk ? `#${rk[i]}` : undefined, t: <><KV k="Made" v={`${m} of ${a}`} /><KV k="Accuracy" v={pct(q, 1)} /><KV k="League" v={pct(l, 1)} /><KV k="Share of shots" v={sh} />{rk && <KV k="Rank" v={`${rk[i]} of ${of}`} />}{opp && <><KV k={`${name} allow`} v={pct(oq, 1)} /><KV k="Defense rank" v={`${r} of ${of}`} /></>}</> }; })} />;
}
const byRank = (r: number | null | undefined, of = 30) => step(r ? (r - (of + 1) / 2) / (of / 2) : null);
/** What the three colours mean. */
export const ZoneKey = ({ a, b }: { a: string; b: string }) => <span className="scale"><span>{a}</span>{STEP.map((c) => <i key={c} style={{ background: c }} />)}<span>{b}</span></span>;
/** Shots counted into the six zones, as made and tried pairs. */
export const toZones = (d: number[][]) => { const o = new Array(12).fill(0) as number[]; for (const x of d) { const k = zoneOf(x[0], x[1], x[3] === 3); o[k * 2] += x[2] ? 1 : 0; o[k * 2 + 1]++; } return o; };
const PERIOD: [string, string][] = [['all', 'Whole game'], ['h1', '1st half'], ['h2', '2nd half'], ['1', '1st quarter'], ['2', '2nd quarter'], ['3', '3rd quarter'], ['4', '4th quarter'], ['ot', 'Overtime']], GAMES: [string, string][] = [['all', 'All games'], ['5', 'Last 5 games'], ['10', 'Last 10 games'], ['20', 'Last 20 games']];
const inPeriod = (p: number, q: string) => q === 'all' || (q === 'ot' ? p > 4 : q === 'h1' ? p < 3 : q === 'h2' ? p > 2 && p < 5 : p === Number(q));
const Pick = ({ n, v, on, o }: { n: string; v: string; on: (x: string) => void; o: [string, string][] }) => <select aria-label={n} value={v} onChange={(e) => on(e.target.value)}>{o.map(([k, x]) => <option key={k} value={k}>{x}</option>)}</select>;
/** The shell both cards share: a season, three readings, the court, and everything else behind one button. */
function ZoneCard({ t, d, sn, setSn, mode, setMode, vs, help, keys, children, more }: { t: string; d: any; sn: number; setSn: (n: number) => void; mode: Read; setMode: (m: Read) => void; vs: boolean; help: string; keys: [string, string]; children: ReactNode; more: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <Card t={t} w="w6 fillh" className="noflip shotc" r={<Seg label={`${t} view`} v={mode} on={setMode} o={[['me', 'Player'], ...(vs ? [['vs', 'vs'], ['def', `${d.opp} defense`]] as const : [])] as [Read, string][]} />}>
    <div className="shotf"><Pick n="Season" v={String(sn)} on={(x) => setSn(Number(x))} o={boot.seasons.NBA.map((x) => [String(x), seasonName('NBA', x)])} /></div>
    {children}
    <div className="zfoot"><span>{help}</span><ZoneKey a={keys[0]} b={keys[1]} /></div>
    {open && <div className="zmore">{more}</div>}
    <button className="zbtn" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide details' : 'Details'}</button></Card>;
}
/** Where a player shoots from, against how the next defense ranks there. */
export function ShotCard({ d, id }: { d: any; id: string }) {
  const z = d.zones, opp = d.opp ? team('NBA', d.opp) : null, [mode0, setMode] = useState<Read>('vs'), mode: Read = z.opp ? mode0 : 'me', [sn, setSn] = useState<number>(d.season), [n, setN] = useState('all'), [q, setQ] = useState('all'), [t, setT] = useState('all'), s = useApi<number[][]>(`shots/${id}/${sn}`);
  const base = useMemo(() => { const days = [...new Set((s.d ?? []).map((x) => x[6]))].sort((a, b) => a - b), keep = new Set(n === 'all' ? days : days.slice(-Number(n))); return (s.d ?? []).filter((x) => keep.has(x[6]) && x[1] < H - RIM && inPeriod(x[4], q) && (t === 'all' || (t === '8' ? x[5] === 8 || TY[x[5]] == null : x[5] === Number(t)))); }, [s.d, n, q, t]);
  const Z = useMemo(() => toZones(base), [base]), tot = total(Z), types = [...new Set((s.d ?? []).map((x) => (TY[x[5]] ? x[5] : 8)))].sort((x, y) => x - y), made = base.filter((x) => x[2]).length;
  return <ZoneCard t="Shooting zones" d={d} sn={sn} setSn={setSn} mode={mode} setMode={setMode} vs={!!z.opp} keys={mode === 'me' ? ['Cold', 'Hot'] : ['Tough', 'Soft']} help={mode === 'vs' ? `Share of shots, then the ${opp?.nick} rank there` : mode === 'def' ? `${opp?.nick} rank at defending each zone` : 'Share of shots, colored by accuracy against the league'}
    more={<><div className="shotf">{<Pick n="Games" v={n} on={setN} o={GAMES} />}<Pick n="Period" v={q} on={setQ} o={PERIOD} /><Pick n="Shot type" v={t} on={setT} o={[['all', 'All shot types'], ...types.map((x) => [String(x), TY[x]] as [string, string])]} /></div>
      <div className="tw"><table className="tight ztab"><thead><tr><th>Zone</th><th>Shots</th><th>FG%</th><th>League</th>{z.opp && <th>{d.opp} rank</th>}</tr></thead><tbody>{ZN.map((nm, i) => ({ nm, i, m: Z[i * 2], a: Z[i * 2 + 1] })).sort((x, y) => y.a - x.a).map((x) => <tr key={x.i}><td>{x.nm}</td><td>{pct(x.a / tot)}</td><td><b>{pct(x.a ? x.m / x.a : null)}</b></td><td className="mut">{pct(z.lg.z[x.i * 2] / z.lg.z[x.i * 2 + 1])}</td>{z.opp && <td>#{z.opp.rk.z[x.i]}</td>}</tr>)}</tbody></table></div><p className="xs dim">{made} of {base.length} made. #1 is the toughest defense, #30 the easiest.</p></>}>
    {s.err ? <Fail e={s.err} retry={s.retry} /> : !s.d ? <div className="pad"><Load h={220} /></div> : !base.length ? <Empty t="No shots match" /> : <ZoneCourt z={Z} lg={z.lg.z} opp={mode === 'me' ? null : z.opp} read={mode} name={opp?.nick} label={`Shooting zones for ${d.player.name}`} />}</ZoneCard>;
}
/** Where a player's assists turn into baskets. The feed has the passer only on made shots, and only the spot of the shot. */
export function AssistCard({ d, id }: { d: any; id: string }) {
  const z = d.zones, opp = d.opp ? team('NBA', d.opp) : null, ork: number[] | undefined = z.opp?.rk.az, [mode0, setMode] = useState<Read>('vs'), mode: Read = ork ? mode0 : 'me', [sn, setSn] = useState<number>(d.season), [n, setN] = useState('all'), [q, setQ] = useState('all'), s = useApi<{ d: number[][]; who: Record<string, string>; days: number[]; games: number; ast: number }>(`assists/${id}/${sn}`);
  const days = useMemo(() => new Set(n === 'all' ? s.d?.days : s.d?.days.slice(-Number(n))), [s.d, n]), base = useMemo(() => (s.d?.d ?? []).filter((x) => days.has(x[6]) && inPeriod(x[3], q)), [s.d, days, q]);
  // Paint and mid-range are one zone here: few assists come from either alone.
  const six = useMemo(() => base.reduce((o, x) => { o[zoneOf(x[0], x[1], x[2] === 3)]++; return o; }, new Array(6).fill(0) as number[]), [base]), five = (v: number[] | null | undefined) => (v ? [v[0], 0, v[1] + v[2], v[3], v[4], v[5]] : null), Z = five(six)!, L = five(z.lg.az), O = five(z.opp?.az), rk = (i: number) => (i === 2 ? ork?.[6] : ork?.[i]), tot = Math.max(1, base.length), g = Math.max(1, days.size), lt = L?.reduce((p, x) => p + x, 0) || 1, IX = [0, 2, 3, 4, 5], nm = (i: number) => (i === 2 ? 'Paint and mid-range' : ZN[i]);
  const cells = ZN.map((_, i): Cell | null => (i === 1 ? null : { c: mode === 'me' ? step(base.length < 15 || !L ? null : (Z[i] / tot - L[i] / lt) / 0.12) : byRank(rk(i)), a: mode === 'def' ? `#${rk(i)}` : pct(Z[i] / tot), b: mode === 'vs' ? `#${rk(i)}` : undefined, t: <><KV k="Assists" v={`${Z[i]} of ${base.length}`} /><KV k="A game" v={num(Z[i] / g)} /><KV k="League share" v={pct(L ? L[i] / lt : null)} />{ork && <><KV k={`${opp!.nick} allow a game`} v={num(O ? O[i] / z.opp.an : null)} /><KV k="Rank" v={`${rk(i)} of 30`} /></>}</> }));
  const to = [...base.reduce((m, x) => m.set(x[5], (m.get(x[5]) ?? 0) + 1), new Map<number, number>())].sort((x, y) => y[1] - x[1]).slice(0, 8);
  return <><ZoneCard t="Assist zones" d={d} sn={sn} setSn={setSn} mode={mode} setMode={setMode} vs={!!ork} keys={mode === 'me' ? ['Fewer', 'More'] : ['Tough', 'Soft']} help={mode === 'vs' ? `Share of assists, then the ${opp?.nick} rank there` : mode === 'def' ? `${opp?.nick} rank by assists allowed in each zone` : 'Share of assists, colored against the league share'}
    more={<><div className="shotf"><Pick n="Games" v={n} on={setN} o={GAMES} /><Pick n="Period" v={q} on={setQ} o={PERIOD} /></div>
      <div className="tw"><table className="tight ztab"><thead><tr><th>Zone</th><th>Share</th><th>A game</th><th>League</th>{ork && <th>{d.opp} rank</th>}</tr></thead><tbody>{[...IX].sort((x, y) => Z[y] - Z[x]).map((i) => <tr key={i}><td>{nm(i)}</td><td><b>{pct(Z[i] / tot)}</b></td><td>{num(Z[i] / g)}</td><td className="mut">{pct(L ? L[i] / lt : null)}</td>{ork && <td>#{rk(i)}</td>}</tr>)}</tbody></table></div>
      <p className="xs dim">{base.length} assists. Each spot is where the teammate scored, not where the pass came from. Passes that led to a miss are not in the source.{s.d && s.d.days.length < s.d.games ? ` ${s.d.days.length} of ${s.d.games} games read so far.` : ''}</p></>}>
    {s.err ? <Fail e={s.err} retry={s.retry} /> : !s.d ? <div className="pad"><Load h={220} /></div> : !base.length ? <Empty t={s.d.days.length < s.d.games ? 'Still reading this season\'s play-by-play' : 'No assists match'} /> : <ZoneMap cells={cells} label={`Assist zones for ${d.player.name}`} />}</ZoneCard>
    <Card t="Who scores them" w="w6 fillh" className="noflip" r={to.length > 0 && <span className="xs dim">{base.length} assists{n === 'all' ? '' : `, last ${n} games`}</span>}>{!s.d ? <Load h={220} /> : !to.length ? <Empty t="No assists match" /> : <div className="feeds big">{to.map(([w, c]) => <A key={w} to={pLink(`NBA:${w}`)}><Face id={`NBA:${w}`} name={s.d!.who[w]} s={38} /><span className="el gr"><b>{s.d!.who[w]}</b><br /><span className="xs dim">{num(c / g)} a game</span></span><i><u style={{ width: `${(100 * c) / to[0][1]}%` }} /></i><b>{c}</b></A>)}</div>}</Card></>;
}
/** One bar of shot types: width is how often, colour and rank are how the next defense does against them. */
export function TypeBar({ d }: { d: any }) {
  const z = d.zones, T = TY.map((t, i) => ({ t, a: z.t[i * 2 + 1] as number, m: z.t[i * 2] as number, lg: z.lg.t[i * 2] / Math.max(1, z.lg.t[i * 2 + 1]), rk: z.opp?.rk.t[i] as number | undefined })), tot = Math.max(1, T.reduce((q, x) => q + x.a, 0)), R = T.filter((x) => x.a / tot >= 0.05).sort((x, y) => y.a - x.a);
  return <div className="dist" style={{ gridTemplateColumns: R.map((x) => `minmax(96px,${x.a}fr)`).join(' ') }}>{R.map((x) => <div key={x.t} title={`${x.m} of ${x.a}`}><span>{x.t}</span><i style={{ background: x.rk ? byRank(x.rk) : step(x.a < 8 ? null : (x.m / x.a - x.lg) / 0.09) }}><b>{pct(x.a / tot)}{x.rk ? <> <u /> #{x.rk}</> : ''}</b></i></div>)}</div>;
}
