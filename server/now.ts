/** A game while it is played and right after: both teams side by side, the last plays, and every prop against its line. */
import { statValue, type League, type StatLine } from '../shared/markets.ts';
import { abbr } from './teams.ts';
import { parseFlow, type Flow } from './flow.ts';
import type { PgRow } from './nba.ts';
import { live } from './live.ts';
import { byGame, byPlayer, cached, closing, games, played, type Game } from './store.ts';
import { cardP } from './analytics.ts';
import { flowOf } from './deep.ts';

/** One row of the team comparison: name, away and home as numbers for the bar, both as shown, and whether less is better. */
export type Cmp = [string, number, number, string, string, 0 | 1];
export interface Play { t: string; c: string; x: string; s: boolean; sc: string; p?: string }
/** One play and how many points it moved the home side's chance of winning. */
export interface Swing { c: string; x: string; t: string; d: number; sc: string; p?: string }
/** The players on the floor right now, when each came in, and the score since the last change on that side. */
export interface Court { p: string[]; /** Their names, for a starter without a line in the box score yet. */ n: string[]; since: Record<string, string>; pm: number | null; from: string | null; /** Team fouls this quarter. */ pf: number | null; /** This side shoots free throws on every foul now. */ bonus: boolean; to: number | null }
export interface Now { cmp: Cmp[]; flow: Flow | null; plays: Play[]; left: number; z?: Record<string, number[]>; court?: Record<string, Court>; drive?: { t: string; x: string; at: string } | null; /** The plays that moved the chance of winning the most. */ swings?: Swing[] }

const nOf = (s: unknown) => { const x = parseFloat(String(s ?? '')); return Number.isFinite(x) ? x : 0; };
const made = (m: number, a: number) => (a ? `${m}/${a}, ${Math.round((100 * m) / a)}%` : '0/0');
const same = (k: string, a: number, h: number, low: 0 | 1 = 0): Cmp => [k, a, h, String(a), String(h), low];
/** Seconds of regulation still to play. Zero in overtime, because nobody knows how much of it there will be. */
export function secondsLeft(l: League, period: number, clock: string | null | undefined): number {
  const Q = l === 'NBA' ? 720 : 900; if (!period) return 4 * Q; if (period > 4) return 0;
  const p = String(clock ?? '0').split(':').map(Number), s = p.length === 2 ? p[0] * 60 + p[1] : p[0];
  return (4 - period) * Q + (Number.isFinite(s) ? s : 0);
}
type Rows = { team: string; s: StatLine }[];
const add = (rows: Rows, team: string) => { const o: Record<string, number> = {}, z = new Array(12).fill(0) as number[]; let bench = 0; for (const r of rows) if (r.team === team && !r.s.dnp) { for (const [k, v] of Object.entries(r.s)) if (typeof v === 'number') o[k] = (o[k] ?? 0) + v; if (!r.s.st) bench += Number(r.s.pts ?? 0); (r.s as any).z?.forEach((v: number, i: number) => (z[i] += v)); } return { o, z, bench }; };
/** Basketball: added up from the players, plus the four team numbers only the feed has. */
export function nbaCmp(rows: Rows, away: string, home: string, tm: Record<string, any> | null, flow: Flow | null): Cmp[] {
  const A = add(rows, away), H = add(rows, home), a = A.o, h = H.o, x = tm?.[away] ?? {}, y = tm?.[home] ?? {}; if (!a.fga && !h.fga) return [];
  const rate = (k: string, m: string, n: string): Cmp => [k, a[n] ? a[m] / a[n] : 0, h[n] ? h[m] / h[n] : 0, made(a[m] ?? 0, a[n] ?? 0), made(h[m] ?? 0, h[n] ?? 0), 0], one = (k: string, f: string, low: 0 | 1 = 0) => same(k, a[f] ?? 0, h[f] ?? 0, low), feed = (k: string, f: string, low: 0 | 1 = 0): Cmp[] => (x[f] == null || y[f] == null ? [] : [same(k, x[f], y[f], low)]);
  return [rate('Field goals', 'fgm', 'fga'), rate('Threes', 'tpm', 'tpa'), rate('Free throws', 'ftm', 'fta'), one('Rebounds', 'reb'), one('Offensive rebounds', 'oreb'), one('Assists', 'ast'), ...(x.tov != null && y.tov != null ? feed('Turnovers', 'tov', 1) : [one('Turnovers', 'tov', 1)]), one('Steals', 'stl'), one('Blocks', 'blk'), ...feed('Points in the paint', 'paint'), ...feed('Fast break points', 'fb'), same('Bench points', A.bench, H.bench), ...(flow ? [same('Biggest lead', flow.lead.a, flow.lead.h)] : [])];
}
const NFLK: [string, string, 0 | 1][] = [['Total yards', 'totalYards', 0], ['Passing yards', 'netPassingYards', 0], ['Rushing yards', 'rushingYards', 0], ['Yards per play', 'yardsPerPlay', 0], ['First downs', 'firstDowns', 0], ['Third downs', 'thirdDownEff', 0], ['Red zone', 'redZoneAttempts', 0], ['Turnovers', 'turnovers', 1], ['Penalties', 'totalPenaltiesYards', 1], ['Time with the ball', 'possessionTime', 0]];
export function nflCmp(d: any, away: string, home: string): Cmp[] {
  const by: Record<string, Record<string, string>> = {}; for (const t of d.boxscore?.teams ?? []) by[abbr('NFL', t.team.abbreviation)] = Object.fromEntries((t.statistics ?? []).map((s: any) => [s.name, String(s.displayValue)]));
  const a = by[away], h = by[home]; if (!a || !h) return [];
  const val = (k: string, s: string) => { if (k === 'possessionTime') { const [m, q] = s.split(':').map(Number); return m * 60 + (q || 0); } if (k === 'thirdDownEff' || k === 'redZoneAttempts') { const [m, n] = s.split('-').map(Number); return n ? m / n : 0; } return nOf(s); }, say = (k: string, s: string) => (k === 'thirdDownEff' || k === 'redZoneAttempts' ? s.replace('-', '/') : k === 'totalPenaltiesYards' ? `${s.split('-')[0]} for ${s.split('-')[1] ?? 0}` : s);
  return NFLK.filter(([, k]) => a[k] != null && h[k] != null).map(([n, k, low]) => [n, val(k, a[k]), val(k, h[k]), say(k, a[k]), say(k, h[k]), low]);
}
/** The score as it moved, from the list of scoring plays. */
export function nflLiveFlow(d: any, end: number): Flow | null {
  const sp: any[] = d.scoringPlays ?? []; if (!sp.length) return null;
  const wp = new Map<string, number>((d.winprobability ?? []).map((x: any) => [String(x.playId), Math.round(1000 * x.homeWinPercentage) / 10])), sc: number[] = [], w: number[] = [], lead = { ch: 0, tie: 0, h: 0, a: 0, run: ['', 0] as [string, number] }; let last = 0, who = '', run = 0, h0 = 0, a0 = 0, had = true;
  for (const p of sp) {
    const t = 3600 - secondsLeft('NFL', p.period?.number ?? 1, p.clock?.displayValue), h = p.homeScore ?? 0, a = p.awayScore ?? 0, tm = abbr('NFL', p.team?.abbreviation ?? ''), n = h - h0 + a - a0;
    run = tm === who ? run + n : n; who = tm; if (run > lead.run[1]) lead.run = [tm, run];
    const s = Math.sign(h - a); if (!s) lead.tie++; else { if (last && s !== last) lead.ch++; last = s; } lead.h = Math.max(lead.h, h - a); lead.a = Math.max(lead.a, a - h); h0 = h; a0 = a;
    const q = wp.get(String(p.id)); if (q == null) had = false; sc.push(t, h, a); w.push(q ?? 50);
  }
  return { sc, wp: had ? w : null, end: Math.max(end, sc.at(-3)!), first: null, tf: {}, tip: null, lead, st: { h: null, a: null } };
}
/** ESPN marks who is playing. Anything but five a side means the list is between changes, so nothing is shown for that team. */
export function onCourt(d: any): Record<string, Court> {
  const c = d.header.competitions[0], out: Record<string, Court> = {}, per = c.status?.period ?? 1, plays = (d.plays ?? []).filter((p: any) => (p.period?.number ?? 1) === per), name = (n: number) => (n > 4 ? 'OT' : `Q${n}`);
  for (const t of d.boxscore?.players ?? []) {
    const nm = new Map<string, string>(), me = c.competitors.find((x: any) => String(x.team.id) === String(t.team.id)), on = (t.statistics?.[0]?.athletes ?? []).filter((a: any) => a.active && !a.didNotPlay && a.stats?.length).map((a: any) => (nm.set(String(a.athlete.id), a.athlete.displayName), String(a.athlete.id))); if (!me || on.length !== 5) continue;
    const since: Record<string, string> = {}, mine = me.homeAway === 'home' ? 'homeScore' : 'awayScore', his = me.homeAway === 'home' ? 'awayScore' : 'homeScore'; let from: any = null;
    for (const p of plays) if (/substitution/i.test(p.type?.text ?? '') && String(p.team?.id) === String(t.team.id)) { from = p; const i = String(p.participants?.[0]?.athlete?.id); if (on.includes(i)) since[`NBA:${i}`] = `${name(per)} ${p.clock?.displayValue ?? ''}`; }
    const at = from ?? plays[0], last = plays.at(-1), pm = at && last && [at[mine], at[his], last[mine], last[his]].every(Number.isFinite) ? last[mine] - at[mine] - (last[his] - at[his]) : null;
    out[abbr('NBA', me.team.abbreviation)] = { p: on.map((i: string) => `NBA:${i}`), n: on.map((i: string) => nm.get(i) ?? ''), since, pm, from: from ? `${name(per)} ${from.clock?.displayValue ?? ''}` : null, pf: me.fouls?.teamFoulsCurrent ?? null, bonus: !['', 'NONE'].includes(String(me.fouls?.bonusState ?? '')), to: me.timeoutsRemaining ?? null };
  }
  return out;
}
/** The plays that moved ESPN's chance of winning the most, biggest first. Late corrections are added to the end of its list, so `order` puts them back in their place. */
export function swings(d: any, plays: { id: string; c: string; x: string; t: string; sc: string; p?: string }[], order: string[], n = 6): Swing[] {
  const by = new Map(plays.map((p) => [p.id, p])), at = new Map(order.map((x, i) => [x, i])), w = ((d.winprobability ?? []) as any[]).filter((x) => at.has(String(x.playId))).sort((a, b) => at.get(String(a.playId))! - at.get(String(b.playId))!), out: Swing[] = [];
  for (let i = 1; i < w.length; i++) { const p = by.get(String(w[i].playId)), k = Math.round(1000 * (w[i].homeWinPercentage - w[i - 1].homeWinPercentage)) / 10; if (p?.x && Math.abs(k) >= 1) { const { id, ...q } = p; out.push({ ...q, d: k }); } }
  return out.sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, n);
}
/** Everything the live page needs beyond the box score. Nothing here is kept: the next refresh replaces it. */
export function readNow(l: League, d: any, rows: PgRow[], tm: Record<string, any> | null): Now {
  const c = d.header.competitions[0], T = (x: string) => abbr(l, c.competitors.find((q: any) => q.homeAway === x).team.abbreviation), home = T('home'), away = T('away'), st = c.status ?? {}, left = secondsLeft(l, st.period ?? 0, st.displayClock), side = new Map(c.competitors.map((x: any) => [String(x.team.id), abbr(l, x.team.abbreviation)])), id = new Set(rows.map((r) => r.player));
  if (l === 'NBA') {
    const flow = parseFlow(d, rows, true), z: Record<string, number[]> = { [away]: add(rows, away).z, [home]: add(rows, home).z };
    const say = (p: any): Play => { const who = `NBA:${p.participants?.[0]?.athlete?.id}`; return { t: String(side.get(String(p.team?.id)) ?? ''), c: `${(p.period?.number ?? 1) > 4 ? 'OT' : `Q${p.period?.number ?? 1}`} ${p.clock?.displayValue ?? ''}`, x: p.text, s: !!p.scoringPlay, sc: `${p.awayScore}–${p.homeScore}`, p: id.has(who) ? who : undefined }; };
    const real = (d.plays ?? []).filter((p: any) => p.text && !/^(end|start) of|substitution/i.test(`${p.text} ${p.type?.text}`) && !/enters the game/i.test(p.text)), plays = real.slice(-40).reverse().map(say);
    return { cmp: nbaCmp(rows, away, home, tm, flow), flow, plays, left, z, court: onCourt(d), swings: swings(d, real.map((p: any) => { const { s: _, ...q } = say(p); return { ...q, id: String(p.id) }; }), (d.plays ?? []).map((p: any) => String(p.id))) };
  }
  const all = [...(d.drives?.previous ?? []), ...(d.drives?.current ? [d.drives.current] : [])].flatMap((x: any) => (x.plays ?? []).map((p: any) => ({ p, t: abbr(l, x.team?.abbreviation ?? '') }))), seen = new Set<string>();
  const real = all.filter((x) => x.p.text && !seen.has(x.p.id) && seen.add(x.p.id) && !/^(end|two-minute)/i.test(x.p.type?.text ?? '')), say = ({ p, t }: { p: any; t: string }): Play => ({ t, c: `Q${p.period?.number ?? 1} ${p.clock?.displayValue ?? ''}`, x: p.text, s: !!p.scoringPlay, sc: `${p.awayScore}–${p.homeScore}` });
  const cur = d.drives?.current, lp = cur?.plays?.at(-1);
  return { drive: cur?.team ? { t: abbr(l, cur.team.abbreviation), x: cur.description ?? '', at: lp?.end?.downDistanceText ?? lp?.end?.possessionText ?? '' } : null, cmp: nflCmp(d, away, home), flow: nflLiveFlow(d, 3600 - left), left, plays: real.slice(-40).reverse().map(say), swings: swings(d, real.map((x) => { const { s: _, ...q } = say(x); return { ...q, id: String(x.p.id) }; }), all.map((x) => String(x.p.id))) };
}

/** The same comparison for a finished game, from what was saved. */
export function afterCmp(g: Game): Cmp[] {
  if (g.league === 'NBA') return g.stats === 2 ? nbaCmp((byGame.get(g.id) ?? []) as any, g.away, g.home, g.j.tm ?? null, flowOf(g.id)) : live.get(g.id)?.now?.cmp ?? [];
  const a = g.j.tm?.[g.away], h = g.j.tm?.[g.home]; if (!a || !h) return live.get(g.id)?.now?.cmp ?? [];
  const f = (k: string, x: string, low: 0 | 1 = 0): Cmp[] => (a[x] == null || h[x] == null ? [] : [same(k, Math.round(a[x]), Math.round(h[x]), low)]), ypc = (x: any) => (x.car ? x.rush / x.car : 0), ypa = (x: any) => (x.att ? x.pass / x.att : 0), fl = flowOf(g.id);
  return [same('Total yards', a.pass + a.rush, h.pass + h.rush), ...f('Passing yards', 'pass'), ...f('Rushing yards', 'rush'), ['Yards per pass', ypa(a), ypa(h), ypa(a).toFixed(1), ypa(h).toFixed(1), 0], ['Yards per carry', ypc(a), ypc(h), ypc(a).toFixed(1), ypc(h).toFixed(1), 0], ...f('First downs', 'fd'), ...f('Sacks taken', 'sacks', 1), ...f('Turnovers', 'to', 1), ...(fl ? [same('Biggest lead', fl.lead.a, fl.lead.h)] : [])];
}
export const zonesOf = (g: Game) => (g.league !== 'NBA' ? null : g.stats === 2 ? { [g.away]: add((byGame.get(g.id) ?? []) as any, g.away).z, [g.home]: add((byGame.get(g.id) ?? []) as any, g.home).z } : live.get(g.id)?.now?.z ?? null);

/* ---------- props against their lines ---------- */
export const PLAYED: Record<League, string[]> = { NBA: ['pts', 'reb', 'ast', 'pra', 'tpm'], NFL: ['passYds', 'rushYds', 'recYds', 'rec', 'passTd'] };
export interface InPlay { g: string; p: string; m: string; line: number; o: number | null; u: number | null; v: number; /** Where it is heading, an estimate. Null once the game is over. */ e: number | null }
const usual = (p: string) => cached(`use:${p}`, () => { const a = (byPlayer.get(p) ?? []).filter(played).slice(-20), mins = a.reduce((q, x) => q + (Number(x.s.min) || 0), 0); return { n: a.length, min: a.length ? mins / a.length : 0, mins, a }; });
/**
 * So far, plus the player's usual rate over the time he usually still has. Basketball counts minutes: his average over the last 20
 * games, less what he has played, and never more than what is left on the clock. Football uses the share of the game that is left.
 */
export function heading(l: League, p: string, m: string, v: number, min: number, left: number): number | null {
  const x = usual(p); if (x.n < 5) return null;
  const sum = x.a.reduce((q, y) => q + (statValue(l, y.s, m) ?? 0), 0);
  if (l === 'NFL') return v + (sum / x.n) * (left / 3600);
  return x.mins ? v + (sum / x.mins) * Math.max(0, Math.min(left / 60, x.min - min)) : null;
}
export function inPlay(id: string, ms?: string[]): InPlay[] {
  const g = games.get(id); if (!g || (g.state !== 'in' && g.state !== 'post')) return [];
  const l = g.league, L = live.get(id), over = g.state === 'post', rows: { p: string; s: StatLine }[] = over && g.stats === 2 ? (byGame.get(id) ?? []).map((x) => ({ p: x.p, s: x.s })) : (L?.rows ?? []).map((x) => ({ p: x.player, s: x.s })), left = over ? 0 : L?.now?.left ?? 0, out: InPlay[] = [];
  for (const r of rows) {
    if (r.s.dnp || (l === 'NBA' && !(r.s.min > 0))) continue;
    for (const m of ms ?? PLAYED[l]) { const c = closing(id, r.p, m), v = statValue(l, r.s, m); if (!c || v == null) continue; const e = over ? null : heading(l, r.p, m, v, Number(r.s.min) || 0, left); out.push({ g: id, p: r.p, m, line: c.line, o: c.o, u: c.u, v, e: e == null ? null : Math.round(e * 10) / 10 }); }
  }
  return out;
}
/** Tonight's games that are on or just ended, with their props. */
export function tonight(l: League) {
  const now = Date.now(), a = [...games.values()].filter((g) => g.league === l && (g.state === 'in' || (g.state === 'post' && g.start > now - 20 * 3600e3))).sort((x, y) => Number(y.state === 'in') - Number(x.state === 'in') || y.start - x.start), rows = a.flatMap((g) => inPlay(g.id));
  return { games: a.map((g) => ({ id: g.id, start: g.start, state: g.state, home: g.home, away: g.away, hs: g.hs, as: g.as, detail: g.j.detail ?? null, left: g.state === 'in' ? live.get(g.id)?.now?.left ?? null : 0, on: Object.values(live.get(g.id)?.now?.court ?? {}).flatMap((c) => c.p) })), rows, players: Object.fromEntries([...new Set(rows.map((r) => r.p))].map((p) => { const c = cardP(p); return [p, { id: p, name: c.name, team: c.team, pos: c.pos }]; })), ts: Math.max(0, ...a.map((g) => live.get(g.id)?.ts ?? 0)) || null };
}
/** The few things a game card has room for: who leads each side, the shape of the score, and the chance of winning. */
export function glance(g: Game) {
  if (g.state !== 'in' && g.state !== 'post') return null;
  const l = g.league, L = live.get(g.id), rows = g.stats === 2 ? (byGame.get(g.id) ?? []).map((x) => ({ p: x.p, team: x.team, s: x.s })) : (L?.rows ?? []).map((x) => ({ p: x.player, team: x.team, s: x.s }));
  const f = g.state === 'in' ? L?.now?.flow ?? null : flowOf(g.id), top = (t: string) => { const v = (s: any) => (l === 'NBA' ? s.pts + s.reb * 0.7 + s.ast * 0.9 : (s.passYds ?? 0) * 0.4 + (s.rushYds ?? 0) + (s.recYds ?? 0) + 20 * (s.atd ?? 0)), x = rows.filter((r) => r.team === t && !r.s.dnp).sort((a, b) => v(b.s) - v(a.s))[0]; if (!x) return null; const s: any = x.s; return { id: x.p, name: cardP(x.p).name, n: l === 'NBA' ? `${s.pts} pts, ${s.reb} reb, ${s.ast} ast` : s.passYds > 40 ? `${s.passYds} pass yds, ${s.passTd} TD` : (s.recYds ?? 0) >= (s.rushYds ?? 0) ? `${s.rec} rec, ${s.recYds} yds` : `${s.rushAtt} car, ${s.rushYds} yds` }; };
  let mg: number[] | null = null; if (f && f.sc.length >= 6) { const N = 48, n = f.sc.length / 3; mg = []; let i = 0; for (let k = 0; k <= N; k++) { const t = (f.end * k) / N; while (i < n && f.sc[i * 3] <= t) i++; mg.push(i ? f.sc[i * 3 - 2] - f.sc[i * 3 - 1] : 0); } }
  return { a: top(g.away), h: top(g.home), mg, wp: g.state === 'in' ? f?.wp?.at(-1) ?? null : null, ch: f?.lead.ch ?? null, left: L?.now?.left ?? null };
}
