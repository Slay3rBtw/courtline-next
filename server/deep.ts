/** The deeper cuts: advanced rates, lineups, first scorers, officials, same-game pairs, team power and tonight's sheet. */
import { marketsFor, statValue, type League } from '../shared/markets.ts';
import { betResult, board, cardP, dvp, DVP_POS, DVP_STATS, restMap, teamTable, usage } from './analytics.ts';
import { db } from './db.ts';
import type { First, Flow, Stint } from './flow.ts';
import { ratings } from './ratings.ts';
import { byGame, byPlayer, cached, games, leagueGames, played, players, posGroup, season, teams, upcomingGames, type Game, type PG } from './store.ts';

const r1 = (x: number) => Math.round(x * 10) / 10, r2 = (x: number) => Math.round(x * 100) / 100, sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const REG = (g: Game) => g.state === 'post' && g.hs != null;

/* ---------- game flow ---------- */
export const flowOf = (id: string): Flow | null => { const r = db.prepare('SELECT j FROM flow WHERE game=?').get(id) as { j: string } | undefined; return r ? JSON.parse(r.j) : null; };
const flows = (l: League, s: number) => cached(`fl:${l}:${s}`, () => {
  const m = new Map<string, Flow>(), keep = new Map(leagueGames(l, s).map((g) => [g.id, g]));
  for (const r of db.prepare('SELECT f.game,f.j FROM flow f JOIN games g ON g.id=f.game WHERE g.league=? AND g.season=?').iterate(l, s) as Iterable<any>) if (keep.has(r.game)) m.set(r.game, JSON.parse(r.j));
  return m;
});
/** Points in each quarter, for and against, worked out from the running score. Overtime is left out. */
export const quarters = (l: League, s: number) => cached(`qt:${l}:${s}`, () => {
  const Q = l === 'NBA' ? 720 : 900, T = new Map<string, { n: number; f: number[]; a: number[]; lead: [number, number][] }>();
  for (const [id, f] of flows(l, s)) {
    const g = games.get(id)!, q = [[0, 0], [0, 0], [0, 0], [0, 0]]; let h = 0, a = 0;
    for (let i = 0; i < f.sc.length; i += 3) { const k = Math.min(4, Math.ceil(Math.max(1, f.sc[i]) / Q) - 1); if (k < 4) { q[k][0] += f.sc[i + 1] - h; q[k][1] += f.sc[i + 2] - a; } h = f.sc[i + 1]; a = f.sc[i + 2]; }
    for (const home of [true, false]) {
      const t = home ? g.home : g.away, x = T.get(t) ?? T.set(t, { n: 0, f: [0, 0, 0, 0], a: [0, 0, 0, 0], lead: [[0, 0], [0, 0], [0, 0]] }).get(t)!; x.n++; let m = 0;
      q.forEach(([p, r], i) => { x.f[i] += home ? p : r; x.a[i] += home ? r : p; m += home ? p - r : r - p; if (i < 3 && m > 0) { x.lead[i][1]++; if (home ? g.hs! > g.as! : g.as! > g.hs!) x.lead[i][0]++; } });
    }
  }
  const rows = [...T].map(([team, x]) => ({ team, n: x.n, f: x.f.map((v) => r1(v / x.n)), a: x.a.map((v) => r1(v / x.n)), lead: x.lead, rf: [0, 0, 0, 0], ra: [0, 0, 0, 0] }));
  for (let i = 0; i < 4; i++) { [...rows].sort((x, y) => y.f[i] - x.f[i]).forEach((x, k) => (x.rf[i] = k + 1)); [...rows].sort((x, y) => x.a[i] - y.a[i]).forEach((x, k) => (x.ra[i] = k + 1)); }
  return rows;
});

/* ---------- lineups ---------- */
interface Agg { p: string[]; s: number; f: number; a: number; g: Set<string> }
/** Who plays together and how it goes. Uses only games whose rebuilt lineups match the official plus-minus and minutes. */
export const lineups = (t: string, s: number) => cached(`lu:${t}:${s}`, () => {
  const five = new Map<string, Agg>(), two = new Map<string, Agg>(), on = new Map<string, { s: number; f: number; a: number; gp: number; tot: [number, number, number]; m: number[] }>(); let n = 0, all = 0;
  const add = (M: Map<string, Agg>, p: string[], x: Stint, id: string) => { const k = p.join('|'), o = M.get(k) ?? M.set(k, { p, s: 0, f: 0, a: 0, g: new Set() }).get(k)!; o.s += x.b - x.a; o.f += x.f; o.a += x.g; o.g.add(id); };
  for (const [id, f] of flows('NBA', s)) {
    const g = games.get(id)!; if (g.home !== t && g.away !== t) continue; all++; const st = g.home === t ? f.st.h : f.st.a; if (!st) continue; n++;
    const T: [number, number, number] = [sum(st.map((x) => x.b - x.a)), sum(st.map((x) => x.f)), sum(st.map((x) => x.g))], here = new Set(st.flatMap((x) => x.p));
    for (const p of here) { const o = on.get(p) ?? on.set(p, { s: 0, f: 0, a: 0, gp: 0, tot: [0, 0, 0], m: new Array(48).fill(0) }).get(p)!; o.gp++; T.forEach((v, i) => (o.tot[i] += v)); }
    for (const x of st) {
      add(five, x.p, x, id); for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) add(two, [x.p[i], x.p[j]], x, id);
      for (const p of x.p) { const o = on.get(p)!; o.s += x.b - x.a; o.f += x.f; o.a += x.g; for (let m = Math.floor(x.a / 60); m < Math.min(48, Math.ceil(x.b / 60)); m++) o.m[m] += (Math.min(x.b, m * 60 + 60) - Math.max(x.a, m * 60)) / 60; }
    }
  }
  const per = (v: number, sec: number) => (sec ? r1((v / sec) * 2880) : null), row = (x: Agg) => ({ p: x.p.map((q) => ({ id: q, name: players.get(q)?.name ?? 'Unknown' })), min: r1(x.s / 60), gp: x.g.size, f: per(x.f, x.s), a: per(x.a, x.s), net: per(x.f - x.a, x.s), pm: x.f - x.a });
  return {
    n, all, five: [...five.values()].filter((x) => x.s >= 600).sort((a, b) => b.s - a.s).slice(0, 15).map(row), two: [...two.values()].filter((x) => x.s >= 3600).sort((a, b) => b.s - a.s).slice(0, 40).map(row),
    on: [...on].map(([id, o]) => { const os = o.tot[0] - o.s, a = per(o.f - o.a, o.s), b = os >= 600 ? per(o.tot[1] - o.f - (o.tot[2] - o.a), os) : null; return { ...cardP(id), gp: o.gp, min: r1(o.s / 60 / o.gp), on: a, off: b, d: a != null && b != null ? r1(a - b) : null, m: o.m.map((v) => r2(v / o.gp)) }; }).filter((x) => x.gp >= 3 && x.min >= 6).sort((a, b) => b.min - a.min),
  };
});

/* ---------- who scores first ---------- */
export const firsts = (l: League) => cached(`fb:${l}`, () => {
  const s = season(l), P = new Map<string, { g: number; t: number; three: number; sec: number[] }>(), T = new Map<string, { n: number; first: number; tip: number; tips: number; jump: Map<string, [number, number]> }>();
  const tm = (t: string) => T.get(t) ?? T.set(t, { n: 0, first: 0, tip: 0, tips: 0, jump: new Map() }).get(t)!, pl = (p: string) => P.get(p) ?? P.set(p, { g: 0, t: 0, three: 0, sec: [] }).get(p)!, names = new Map<string, [string, string]>();
  for (const [id, f] of flows(l, s)) {
    const g = games.get(id)!, F = f.first as (First & { n?: string }) | null; for (const t of [g.home, g.away]) tm(t).n++;
    if (F) { const x = pl(F.p); x.g++; tm(F.t).first++; if (F.three) x.three++; x.sec.push(F.s); if (F.n) names.set(F.p, [F.n, F.t]); }
    for (const [t, x] of Object.entries(f.tf) as [string, First & { n?: string }][]) { pl(x.p).t++; if (x.n) names.set(x.p, [x.n, t]); }
    if (f.tip) for (const [t, who] of [[g.home, f.tip.h], [g.away, f.tip.a]] as const) { const o = tm(t), w = f.tip.w === t; o.tips++; if (w) o.tip++; if (who) { const j = o.jump.get(who) ?? [0, 0]; j[1]++; if (w) j[0]++; o.jump.set(who, j); } }
  }
  const list = [...P].map(([id, x]) => {
    const c = cardP(id), a = (byPlayer.get(id) ?? []).filter((q) => q.g.season === s && played(q) && flows(l, s).has(q.g.id)), st = l === 'NBA' ? a.filter((q) => q.s.st).length : a.length, nm = names.get(id);
    return { ...c, name: c.name === 'Unknown' && nm ? nm[0] : c.name, team: c.team || nm?.[1] || '', gp: a.length, st, g: x.g, t: x.t, three: x.three };
  }).sort((a, b) => b.g - a.g || b.t - a.t);
  const teamsOut = [...T].map(([team, o]) => ({ team, n: o.n, first: o.first, tip: o.tip, tips: o.tips, jump: [...o.jump].map(([id, [w, n]]) => ({ ...cardP(id), w, n })).sort((a, b) => b.n - a.n).slice(0, 3) })).sort((a, b) => b.first / b.n - a.first / a.n);
  return { season: s, games: flows(l, s).size, players: list, teams: teamsOut, next: upcomingGames(l).map((g) => ({ id: g.id, home: g.home, away: g.away, start: g.start })) };
});

/* ---------- officials ---------- */
export const refs = (l: League, s: number) => cached(`rf:${l}:${s}`, () => {
  const R = new Map<string, Game[]>(), all = (s ? leagueGames(l, s) : [...games.values()].filter((g) => g.league === l)).filter((g) => REG(g) && g.stats === 2);
  for (const g of all) for (const n of (l === 'NBA' ? g.j.refs ?? [] : g.j.ref ? [g.j.ref] : []) as string[]) (R.get(n) ?? R.set(n, []).get(n)!).push(g);
  const cache = new Map<string, [number, number]>(), whistle = (g: Game) => { let v = cache.get(g.id); if (!v) { const b = byGame.get(g.id) ?? []; v = l === 'NBA' ? [sum(b.map((x) => x.s.pf ?? 0)), sum(b.map((x) => x.s.fta ?? 0))] : [sum(Object.values<any>(g.j.tm ?? {}).map((x) => x.pen ?? 0)), 0]; cache.set(g.id, v); } return v; };
  const line = (a: Game[]) => { const br = a.map((g) => betResult(g, true)), c = (k: 'ats' | 'ou', v: string) => br.filter((x) => x[k] === v).length, tot = a.filter((g) => g.odds?.close?.total != null); return { n: a.length, pts: r1(sum(a.map((g) => g.hs! + g.as!)) / a.length), vs: tot.length ? r1(sum(tot.map((g) => g.hs! + g.as! - g.odds.close.total)) / tot.length) : null, o: c('ou', 'O'), u: c('ou', 'U'), hw: a.filter((g) => g.hs! > g.as!).length, hc: c('ats', 'W'), ha: c('ats', 'L'), pf: r1(sum(a.map((g) => whistle(g)[0])) / a.length), fta: r1(sum(a.map((g) => whistle(g)[1])) / a.length) }; };
  return { avg: all.length ? line(all) : null, rows: [...R].map(([name, a]) => ({ name, ...line(a), last: [...a].sort((x, y) => y.start - x.start).slice(0, 5).map((g) => ({ id: g.id, home: g.home, away: g.away, hs: g.hs, as: g.as, start: g.start, total: g.odds?.close?.total ?? null })) })).filter((x) => x.n >= (l === 'NBA' ? 8 : 5)).sort((a, b) => b.n - a.n) };
});

/* ---------- same-game pairs ---------- */
const PAIR: Record<League, string[]> = { NBA: ['pts', 'reb', 'ast', 'tpm', 'pra'], NFL: ['passYds', 'passTd', 'cmp', 'rushYds', 'rushAtt', 'recYds', 'rec', 'atd'] };
const corr = (a: number[], b: number[]) => { const n = a.length, x = sum(a) / n, y = sum(b) / n; let p = 0, q = 0, r = 0; for (let i = 0; i < n; i++) { p += (a[i] - x) * (b[i] - y); q += (a[i] - x) ** 2; r += (b[i] - y) ** 2; } return q && r ? p / Math.sqrt(q * r) : 0; };
/** For two teammates priced tonight: how often each side landed together in games both played for this team. */
export const pairs = (gid: string) => cached(`cb:${gid}`, () => {
  const g = games.get(gid); if (!g) return null; const l = g.league, B = board(l), least = l === 'NBA' ? 15 : 8, minS = season(l) - 1;
  const legs = (B.rows as any[]).filter((r) => r.g === gid && PAIR[l].includes(r.m) && (r.over || r.under)), out: any[] = [];
  const parts = (m: string) => marketsFor(l).find((x) => x.key === m)!.stats, log = new Map<string, Map<string, PG>>();
  const own = (p: string) => { let m = log.get(p); if (!m) { const t = players.get(p)!.team; m = new Map((byPlayer.get(p) ?? []).filter((x) => x.team === t && x.g.season >= minS && played(x)).map((x) => [x.g.id, x])); log.set(p, m); } return m; };
  for (let i = 0; i < legs.length; i++) for (let j = i + 1; j < legs.length; j++) {
    const a = legs[i], b = legs[j]; if (players.get(a.p)!.team !== players.get(b.p)!.team) continue; if (a.p === b.p && parts(a.m).some((k) => parts(b.m).includes(k))) continue;
    const A = own(a.p), Z = own(b.p), va: number[] = [], vb: number[] = [];
    for (const [id, x] of A) { const y = Z.get(id); if (!y) continue; const p = statValue(l, x.s, a.m), q = statValue(l, y.s, b.m); if (p != null && q != null) { va.push(p); vb.push(q); } }
    if (va.length < least) continue; const c = [0, 0, 0, 0]; let n = 0; va.forEach((p, k) => { const q = vb[k]; if (p === a.line || q === b.line) return; n++; c[(p > a.line ? 0 : 2) + (q > b.line ? 0 : 1)]++; });
    if (n >= least) out.push([i, j, n, c, r2(corr(va, vb))]);
  }
  return { game: { id: g.id, home: g.home, away: g.away, start: g.start }, legs: legs.map((r) => ({ p: r.p, m: r.m, line: r.line, over: r.over, under: r.under, books: r.books, mkt: r.mkt })), players: Object.fromEntries([...new Set(legs.map((r) => r.p))].map((p) => [p, B.players[p]])), pairs: out };
});
/** How a whole slip did in the past: the games in which every player on it from one team played together. */
export function together(refs: { g: string; p: string; m: string; side: string; line: number }[]) {
  const by = new Map<string, typeof refs>(); for (const x of refs) { const p = players.get(x.p); if (p) { const k = `${x.g}|${p.team}`; (by.get(k) ?? by.set(k, []).get(k)!).push(x); } }
  return [...by.values()].map((a) => {
    const l = players.get(a[0].p)!.league, t = players.get(a[0].p)!.team, logs = a.map((x) => new Map((byPlayer.get(x.p) ?? []).filter((q) => q.team === t && q.g.season >= season(l) - 1 && played(q)).map((q) => [q.g.id, q]))), each = a.map(() => 0); let n = 0, all = 0;
    for (const id of logs[0].keys()) { if (!logs.every((m) => m.has(id))) continue; const ok = a.map((x, i) => { const v = statValue(l, logs[i].get(id)!.s, x.m); return v == null || v === x.line ? null : v > x.line === (x.side === 'over'); }); if (ok.includes(null)) continue; n++; ok.forEach((y, i) => { if (y) each[i]++; }); if (ok.every(Boolean)) all++; }
    return { team: t, league: l, legs: a.length, n, all, each };
  });
}

/* ---------- advanced rates ---------- */
export interface Met { k: string; label: string; g: string; d?: number; low?: boolean; pct?: boolean; /** A habit, not a skill, so high is not good and low is not bad. */ style?: boolean; tip?: string; pos?: string[] }
const W = ['WR', 'TE', 'RB'], R = ['RB', 'QB'];
export const METS: Record<League, Met[]> = {
  NBA: [
    { k: 'pts36', label: 'Points per 36', g: 'Scoring' }, { k: 'usg', label: 'Usage', pct: true, g: 'Scoring', tip: 'Share of team plays finished while on the floor' }, { k: 'ts', label: 'True shooting', pct: true, g: 'Scoring', tip: 'Shooting that counts threes and free throws' }, { k: 'efg', label: 'Effective FG', pct: true, g: 'Scoring' }, { k: 'ftr', label: 'Free throw rate', d: 2, g: 'Scoring', tip: 'Free throws taken per shot' }, { k: 'self', label: 'Self-created makes', pct: true, g: 'Scoring', tip: 'Made shots that were not assisted' },
    { k: 'rimr', style: true, label: 'Shots at the rim', pct: true, g: 'Shooting' }, { k: 'rimp', label: 'Rim FG', pct: true, g: 'Shooting' }, { k: 'midr', style: true, label: 'Mid-range shots', pct: true, g: 'Shooting' }, { k: 'midp', label: 'Mid-range FG', pct: true, g: 'Shooting' }, { k: 'tpr', style: true, label: 'Shots from three', pct: true, g: 'Shooting' }, { k: 'tpp', label: '3-point FG', pct: true, g: 'Shooting' }, { k: 'ftp', label: 'Free throws', pct: true, g: 'Shooting' },
    { k: 'ast36', label: 'Assists per 36', g: 'Playmaking' }, { k: 'astp', label: 'Assist rate', pct: true, g: 'Playmaking', tip: 'Share of teammates\' baskets assisted while on the floor' }, { k: 'tovp', label: 'Turnover rate', pct: true, low: true, g: 'Playmaking', tip: 'Turnovers per 100 plays used' },
    { k: 'reb36', label: 'Rebounds per 36', g: 'Rebounding' }, { k: 'orbp', label: 'Offensive rebound rate', pct: true, g: 'Rebounding' }, { k: 'drbp', label: 'Defensive rebound rate', pct: true, g: 'Rebounding' },
    { k: 'stl36', label: 'Steals per 36', g: 'Defense', d: 2 }, { k: 'blk36', label: 'Blocks per 36', g: 'Defense', d: 2 }, { k: 'pf36', label: 'Fouls per 36', low: true, g: 'Defense' }, { k: 'pm48', label: 'Plus-minus per 48', g: 'Impact' }, { k: 'min', label: 'Minutes', g: 'Impact' },
  ],
  NFL: [
    { k: 'epap', label: 'EPA per dropback', d: 2, g: 'Passing', pos: ['QB'], tip: 'Expected points added on each dropback' }, { k: 'cpoe', label: 'Completion over expected', d: 1, g: 'Passing', pos: ['QB'], tip: 'Completion rate against what the throws should yield' }, { k: 'ypa', label: 'Yards per attempt', d: 1, g: 'Passing', pos: ['QB'] }, { k: 'tdp', label: 'Touchdown rate', pct: true, g: 'Passing', pos: ['QB'] }, { k: 'intp', label: 'Interception rate', pct: true, low: true, g: 'Passing', pos: ['QB'] }, { k: 'pdot', style: true, label: 'Depth of throws', d: 1, g: 'Passing', pos: ['QB'] }, { k: 'ttt', style: true, label: 'Time to throw', d: 2, g: 'Passing', pos: ['QB'], tip: 'Seconds, from player tracking' }, { k: 'agg', style: true, label: 'Tight-window throws', pct: true, g: 'Passing', pos: ['QB'], tip: 'Throws with a defender within a yard, from player tracking' }, { k: 'skp', label: 'Sack rate', pct: true, low: true, g: 'Passing', pos: ['QB'] },
    { k: 'car', label: 'Carries per game', g: 'Rushing', pos: R }, { k: 'ypc', label: 'Yards per carry', d: 1, g: 'Rushing', pos: R }, { k: 'epar', label: 'EPA per carry', d: 2, g: 'Rushing', pos: R }, { k: 'ryoe', label: 'Yards over expected per carry', d: 2, g: 'Rushing', pos: ['RB'], tip: 'From player tracking' }, { k: 'box', style: true, label: 'Runs into heavy boxes', pct: true, g: 'Rushing', pos: ['RB'], tip: 'Eight or more defenders near the line, from player tracking' }, { k: 'fdr', label: 'First down rate, runs', pct: true, g: 'Rushing', pos: R }, { k: 'rzc', label: 'Red zone carries per game', d: 1, g: 'Rushing', pos: R },
    { k: 'tsh', label: 'Target share', pct: true, g: 'Receiving', pos: W }, { k: 'ash', label: 'Air yards share', pct: true, g: 'Receiving', pos: ['WR', 'TE'] }, { k: 'ypt', label: 'Yards per target', d: 1, g: 'Receiving', pos: W }, { k: 'epat', label: 'EPA per target', d: 2, g: 'Receiving', pos: W }, { k: 'rdot', style: true, label: 'Depth of target', d: 1, g: 'Receiving', pos: ['WR', 'TE'] }, { k: 'ctch', label: 'Catch rate', pct: true, g: 'Receiving', pos: W }, { k: 'yacr', label: 'Yards after catch', d: 1, g: 'Receiving', pos: W }, { k: 'yacx', label: 'After catch over expected', d: 1, g: 'Receiving', pos: ['WR', 'TE'], tip: 'From player tracking' }, { k: 'sep', label: 'Separation', d: 1, g: 'Receiving', pos: ['WR', 'TE'], tip: 'Yards from the nearest defender when the ball arrives, from player tracking' }, { k: 'cush', style: true, label: 'Cushion', d: 1, g: 'Receiving', pos: ['WR', 'TE'], tip: 'Yards the defender gives at the snap, from player tracking' }, { k: 'rzt', label: 'Red zone targets per game', d: 1, g: 'Receiving', pos: W },
    { k: 'snap', label: 'Snap share', pct: true, g: 'Role' }, { k: 'tdg', label: 'Touchdowns per game', d: 2, g: 'Role' }, { k: 'fpg', label: 'Fantasy points (PPR)', g: 'Role' },
  ],
};
/** Season rates for every regular, with each one's percentile among players at the same position. */
export const advanced = (l: League, s: number) => cached(`ad:${l}:${s}`, () => {
  const ngs = new Map<string, any>(); if (l === 'NFL') for (const r of db.prepare('SELECT player,kind,j FROM ngs WHERE season=?').all(s) as any[]) ngs.set(`${r.player}|${r.kind}`, JSON.parse(r.j));
  const team = new Map<string, any>(); if (l === 'NBA') for (const g of leagueGames(l, s)) if (REG(g) && g.stype === 2) for (const t of [g.home, g.away]) { const o = { min: 0, fga: 0, fta: 0, tov: 0, fgm: 0, oreb: 0, dreb: 0 } as Record<string, number>; for (const x of byGame.get(g.id) ?? []) if (x.team === t && !x.s.dnp) for (const k of Object.keys(o)) o[k] += x.s[k] ?? 0; team.set(`${g.id}|${t}`, o); }
  const rows: { id: string; name: string; pos: string; team: string; gp: number; v: Record<string, number | null>; p: Record<string, number> }[] = [], most = Math.max(1, ...[...byPlayer.values()].map((a) => a.filter((x) => x.g.league === l && x.g.season === s && x.g.stype === 2 && played(x)).length));
  for (const [id, all] of byPlayer) {
    const p = players.get(id); if (p?.league !== l) continue; const a = all.filter((x) => x.g.season === s && x.g.stype === 2 && played(x)), n = a.length; if (n < Math.max(2, most * 0.25)) continue;
    const S = (k: string) => a.reduce((q, x) => q + (x.s[k] ?? 0), 0), q = (x: number, y: number, m = 100) => (y > 0 ? (m * x) / y : null), v: Record<string, number | null> = {};
    if (l === 'NBA') {
      const min = S('min'); if (min / n < 12) continue; const fga = S('fga'), fta = S('fta'), z = new Array(12).fill(0), T = { min: 0, pl: 0, fgm: 0, orb: 0, drb: 0 }; let h = 0, hm = 0, pmMin = 0, pm = 0;
      // Team totals are scaled to the player's own minutes in each game, the standard way to build usage and rebound rates.
      for (const x of a) { x.s.z?.forEach((y: number, i: number) => (z[i] += y)); const o = team.get(`${x.g.id}|${x.team}`), e = team.get(`${x.g.id}|${x.opp}`); if (o && e && o.min) { const f = x.s.min / (o.min / 5); T.pl += f * (o.fga + 0.44 * o.fta + o.tov); T.fgm += f * o.fgm; T.orb += f * (o.oreb + e.dreb); T.drb += f * (o.dreb + e.oreb); } if (x.s.ah2 != null) { h += x.s.ah2 + x.s.ah3; hm += x.s.fgm; } if (x.s.pm != null) { pm += x.s.pm; pmMin += x.s.min; } }
      const zt = z.reduce((t, y, i) => t + (i % 2 ? y : 0), 0), three = z[6] + z[8] + z[10];
      Object.assign(v, { min: min / n, pts36: q(S('pts'), min, 36), reb36: q(S('reb'), min, 36), ast36: q(S('ast'), min, 36), stl36: q(S('stl'), min, 36), blk36: q(S('blk'), min, 36), pf36: q(S('pf'), min, 36), pm48: q(pm, pmMin, 48), usg: q(fga + 0.44 * fta + S('tov'), T.pl), ts: q(S('pts'), 2 * (fga + 0.44 * fta)), efg: q(S('fgm') + 0.5 * S('tpm'), fga), ftr: q(fta, fga, 1), self: hm >= 20 ? q(hm - h, hm) : null, tpr: q(S('tpa'), fga), tpp: S('tpa') >= 15 ? q(S('tpm'), S('tpa')) : null, ftp: fta >= 15 ? q(S('ftm'), fta) : null, rimr: q(z[1], zt), rimp: z[1] >= 15 ? q(z[0], z[1]) : null, midr: q(z[3] + z[5], zt), midp: z[3] + z[5] >= 15 ? q(z[2] + z[4], z[3] + z[5]) : null, astp: q(S('ast'), T.fgm - S('fgm')), tovp: q(S('tov'), fga + 0.44 * fta + S('tov')), orbp: q(S('oreb'), T.orb), drbp: q(S('dreb'), T.drb) }); void three;
    } else {
      const pos = posGroup(p), at = S('passAtt'), sk = S('sk'), ca = S('rushAtt'), tg = S('tgts'), G = (k: string, f: string) => ngs.get(`${id}|${k}`)?.[f] ?? null; if (!['QB', 'RB', 'WR', 'TE'].includes(pos) || (pos === 'QB' ? at / n < 10 : (ca + tg) / n < 2)) continue; let cw = 0, cp = 0; for (const x of a) if (x.s.cpoe != null) { cw += x.s.passAtt; cp += x.s.cpoe * x.s.passAtt; }
      if (pos === 'QB') Object.assign(v, { epap: q(S('epaP'), at + sk, 1), cpoe: cw ? cp / cw : null, ypa: q(S('passYds'), at, 1), tdp: q(S('passTd'), at), intp: q(S('int'), at), pdot: q(S('pAir'), at, 1), ttt: G('passing', 'avg_time_to_throw'), agg: G('passing', 'aggressiveness'), skp: q(sk, at + sk) });
      if (pos === 'QB' || pos === 'RB') Object.assign(v, { car: ca / n, ypc: ca >= 10 ? q(S('rushYds'), ca, 1) : null, epar: ca >= 10 ? q(S('epaR'), ca, 1) : null, fdr: ca >= 10 ? q(S('fdR'), ca) : null, rzc: S('rzc') / n });
      if (pos === 'RB') Object.assign(v, { ryoe: G('rushing', 'rush_yards_over_expected_per_att'), box: G('rushing', 'percent_attempts_gte_eight_defenders') });
      if (pos !== 'QB') { Object.assign(v, { tsh: S('tshare') / n, ypt: tg >= 10 ? q(S('recYds'), tg, 1) : null, epat: tg >= 10 ? q(S('epaC'), tg, 1) : null, ctch: tg >= 10 ? q(S('rec'), tg) : null, yacr: S('rec') >= 8 ? q(S('yac'), S('rec'), 1) : null, rzt: S('rzt') / n }); if (pos !== 'RB') Object.assign(v, { ash: S('ays') / n, rdot: tg >= 10 ? q(S('airYds'), tg, 1) : null, yacx: G('receiving', 'avg_yac_above_expectation'), sep: G('receiving', 'avg_separation'), cush: G('receiving', 'avg_cushion') }); }
      Object.assign(v, { snap: S('snapPct') / n, tdg: S('atd') / n, fpg: S('fpts') / n });
    }
    for (const m of METS[l]) if (v[m.k] != null) v[m.k] = Math.round(v[m.k]! * 10 ** Math.max(1, m.d ?? 1)) / 10 ** Math.max(1, m.d ?? 1);
    rows.push({ id, name: p.name, pos: posGroup(p), team: a.at(-1)!.team, gp: n, v, p: {} });
  }
  for (const pos of new Set(rows.map((x) => x.pos))) { const g = rows.filter((x) => x.pos === pos); for (const m of METS[l]) { const a = g.filter((x) => x.v[m.k] != null); if (a.length < 8) continue; const o = a.map((x) => x.v[m.k]!).sort((x, y) => x - y); for (const x of a) { const y = x.v[m.k]!, lo = o.findIndex((w) => w >= y), hi = o.length - 1 - [...o].reverse().findIndex((w) => w <= y), c = Math.round((100 * (lo + hi)) / 2 / (o.length - 1)); x.p[m.k] = m.low ? 100 - c : c; } } }
  return { mets: METS[l], rows };
});
/** What the player page adds on top of the prop research. */
export function more(id: string) {
  const p = players.get(id); if (!p) return null; const l = p.league, s = season(l), ad = advanced(l, s), me = ad.rows.find((x) => x.id === id) ?? null, lu = l === 'NBA' ? lineups(p.team, s) : null, f = firsts(l).players.find((x) => x.id === id) ?? null, a = (byPlayer.get(id) ?? []).filter((x) => x.g.season === s && played(x));
  const z = new Array(12).fill(0); let ftm = 0, h2 = 0, h3 = 0, m2 = 0, m3 = 0; if (l === 'NBA') for (const x of a) { x.s.z?.forEach((v: number, i: number) => (z[i] += v)); ftm += x.s.ftm ?? 0; if (x.s.ah2 != null) { h2 += x.s.ah2; h3 += x.s.ah3; m3 += x.s.tpm; m2 += x.s.fgm - x.s.tpm; } }
  return { mets: ad.mets, me, peers: ad.rows.filter((x) => x.pos === posGroup(p)).length, pos: posGroup(p), on: lu?.on.find((x) => x.id === id) ?? null, lineups: lu ? { n: lu.n, all: lu.all, five: lu.five.filter((x) => x.p.some((q) => q.id === id)).slice(0, 5), two: lu.two.filter((x) => x.p.some((q) => q.id === id)).slice(0, 9) } : null, first: f, mix: l === 'NBA' && a.length ? { rim: z[0] * 2, paint: z[2] * 2, mid: z[4] * 2, three: (z[6] + z[8] + z[10]) * 3, ft: ftm, h2, h3, m2, m3 } : null };
}

/* ---------- power ---------- */
export const power = (l: League) => cached(`pw:${l}`, () => {
  const s = season(l), R = ratings(l), T = [...teams.values()].filter((t) => t.league === l).map((t) => t.abbr), net = new Map(T.map((t) => [t, (R.off.get(t) ?? 0) + (R.def.get(t) ?? 0)])), rest = restMap(l), avg = (a: number[]) => (a.length ? r1(sum(a) / a.length) : null), tt = teamTable(l, s).rows;
  const rows = T.map((t) => {
    const a = leagueGames(l, s).filter((g) => (g.home === t || g.away === t) && g.stype === 2), done = a.filter(REG), left = a.filter((g) => g.state === 'pre'), o = (g: Game) => net.get(g.home === t ? g.away : g.home) ?? 0, h = R.hist.get(t) ?? [], ago = h.at(-(l === 'NBA' ? 11 : 5));
    return { team: t, net: r1(net.get(t)!), off: r1(R.off.get(t) ?? 0), def: r1(R.def.get(t) ?? 0), move: ago ? r1(net.get(t)! - ago[1]) : null, played: avg(done.map(o)), next5: avg(left.slice(0, 5).map(o)), left: avg(left.map(o)), n: left.length, b2b: l === 'NBA' ? left.filter((g) => rest.get(`${g.id}|${t}`) === 0).length : null, home: left.filter((g) => g.home === t).length, rec: (() => { const x = tt.find((q) => q.team === t); return x ? [x.w, x.l, x.t] : null; })(), hist: h.map(([d, v]) => [d, r1(v)]) };
  }).sort((a, b) => b.net - a.net);
  return { rows };
});

/* ---------- tonight's sheet ---------- */
export const sheet = (l: League) => cached(`sh:${l}`, () => {
  const s = season(l), next = upcomingGames(l), tt = new Map(teamTable(l, s).rows.map((x) => [x.team, x])), rest = restMap(l), K = l === 'NBA' ? ['drtg', 'pace', 'oefg', 'otpm', 'opaint', 'oreba', 'oast', 'ofta', 'otov'] : ['opp', 'oypg', 'oepa', 'opass', 'orush', 'oypc', 'sacks', 'tk'], D = dvp(l, s), D2 = dvp(l, s, l === 'NBA' ? 15 : 6);
  const rows = next.flatMap((g) => [g.away, g.home].map((t) => { const home = g.home === t, opp = home ? g.away : g.home, c = g.odds?.close, sp = c?.spread == null ? null : home ? c.spread : -c.spread || 0, o = tt.get(opp); return { g: g.id, start: g.start, team: t, opp, home, sp, total: c?.total ?? null, imp: sp != null && c?.total != null ? r1((c.total - sp) / 2) : null, rest: rest.get(`${g.id}|${t}`) ?? null, orest: rest.get(`${g.id}|${opp}`) ?? null, v: Object.fromEntries(K.map((k) => [k, o ? [o.v[k], o.rank[k]] : null])) }; }));
  const spots: any[] = [], n = l === 'NBA' ? 30 : 32, wm = new Map<string, number>();
  // Small counting stats swing the most in percent, so spots are ordered by how unusual the number is for that stat.
  const wide = (pos: string, k: string) => { let v = wm.get(pos + k); if (!v) { const a = D.map((x) => x.c[pos][k].d).filter((x: any) => x != null) as number[]; v = Math.sqrt(sum(a.map((x) => x * x)) / Math.max(1, a.length)) || 1; wm.set(pos + k, v); } return v; };
  for (const r of rows) { const d = D.find((x) => x.team === r.opp), e = D2.find((x) => x.team === r.opp); if (!d || !e) continue; for (const pos of DVP_POS[l]) { const u = usage(l, r.team).filter((x: any) => posGroup(players.get(x.id)) === pos && !/out|reserve/i.test(x.inj?.status ?? '')), who = u.slice(0, pos === 'QB' ? 1 : 2) as any[]; if (!who.length) continue; for (const k of DVP_STATS[l][pos]) { const c = d.c[pos][k], f = e.c[pos][k]; if (c.d == null || f.d == null || (c.v ?? 0) < 1 || k === 'int' || (k === 'blk' && !['PF', 'C'].includes(pos))) continue; const z = Math.abs(c.d) / wide(pos, k); if (c.r > n - 6 && f.r > n - 10) spots.push({ z, up: 1, pos, k, team: r.team, opp: r.opp, g: r.g, v: c.v, d: c.d, r: c.r, l: f.d, who: who.map((x) => ({ id: x.id, name: x.name, team: r.team })) }); if (c.r <= 6 && f.r <= 10) spots.push({ z, up: 0, pos, k, team: r.team, opp: r.opp, g: r.g, v: c.v, d: c.d, r: c.r, l: f.d, who: who.map((x) => ({ id: x.id, name: x.name, team: r.team })) }); } } }
  return { cols: teamTable(l, s).cols.filter((c) => K.includes(c.k)).sort((a, b) => K.indexOf(a.k) - K.indexOf(b.k)), rows, spots: spots.sort((a, b) => b.z - a.z) };
});
