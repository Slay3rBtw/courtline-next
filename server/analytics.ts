import { marketsFor, statValue, type League, type StatLine } from '../shared/markets.ts';
import { FOE, WINS } from '../shared/foe.ts';
import { ev, noVig, toDecimal } from '../shared/odds.ts';
import { db } from './db.ts';
import { blend, MODELED, trained, winProb } from './model.ts';
import { byGame, byPlayer, cached, closing, games, HEAVE, leagueGames, lines, played, players, posGroup, season, teamOf, teams, type Game, type Line, type PG } from './store.ts';

const r1 = (x: number) => Math.round(x * 10) / 10, r3 = (x: number) => Math.round(x * 1000) / 1000;
const DAY = 864e5;

export const cardP = (id: string) => { const p = players.get(id); return p ? { id, name: p.name, pos: p.pos, team: p.team, img: p.img, inj: p.inj ? { l: p.league, status: p.inj.status, part: p.inj.part, back: p.inj.back, note: p.inj.note, fs: p.inj.fs ?? null, date: p.inj.date ?? null } : null } : { id, name: 'Unknown', pos: '', team: '', img: null, inj: null }; };

/* ---------- team tables ---------- */
interface TG { g: Game; team: string; opp: string; home: boolean; pf: number; pa: number; s: Record<string, number>; z: number[]; t: number[]; pz: number[]; rg: number[]; /** Assisted baskets by zone, or null when the game has not been read for passers. */ az: number[] | null; tm: any }
/** One row per team per finished game, summed from player box scores. */
const teamGames = (l: League, s: number) => cached(`tg:${l}:${s}`, () => {
  const out: TG[] = [];
  for (const g of leagueGames(l, s)) {
    if (g.state !== 'post' || g.stats !== 2 || g.hs == null || g.stype === 1) continue;
    for (const home of [true, false]) {
      const team = home ? g.home : g.away, opp = home ? g.away : g.home, sum: Record<string, number> = {}, z = new Array(12).fill(0), t = new Array(18).fill(0), pz = new Array(36).fill(0), rg = new Array(14).fill(0); let az: number[] | null = null;
      for (const x of byGame.get(g.id) ?? []) {
        if (x.team !== team || x.s.dnp) continue;
        for (const [k, v] of Object.entries(x.s)) if (typeof v === 'number') sum[k] = (sum[k] ?? 0) + v;
        x.s.z?.forEach((v: number, i: number) => (z[i] += v)); x.s.t?.forEach((v: number, i: number) => (t[i] += v)); x.s.pz?.forEach((v: number, i: number) => (pz[i] += v)); x.s.rg?.forEach((v: number, i: number) => (rg[i] += v)); if (x.s.az) { az ??= new Array(6).fill(0) as number[]; x.s.az.forEach((v: number, i: number) => (az![i] += v)); }
      }
      out.push({ g, team, opp, home, pf: home ? g.hs! : g.as!, pa: home ? g.as! : g.hs!, s: sum, z, t, pz, rg, az, tm: g.j.tm?.[team] ?? {} });
    }
  }
  return out;
});
export interface Col { k: string; label: string; low?: boolean; d?: number; pct?: boolean; g: 'Core' | 'Offense' | 'Defense' | 'Betting'; tip?: string }
export const COLS: Record<League, Col[]> = {
  NBA: [
    { k: 'ppg', label: 'PTS', g: 'Core' }, { k: 'opp', label: 'OPP', low: true, g: 'Core' }, { k: 'ortg', label: 'ORTG', g: 'Core', tip: 'Points per 100 possessions' }, { k: 'drtg', label: 'DRTG', low: true, g: 'Core', tip: 'Points allowed per 100 possessions' }, { k: 'net', label: 'NET', g: 'Core' }, { k: 'pace', label: 'PACE', g: 'Core', tip: 'Possessions per 48 minutes' },
    { k: 'efg', label: 'eFG%', g: 'Offense' }, { k: 'tpm', label: '3PM', g: 'Offense' }, { k: 'tpa', label: '3PA', g: 'Offense' }, { k: 'tpp', label: '3P%', g: 'Offense' }, { k: 'fta', label: 'FTA', g: 'Offense' }, { k: 'reb', label: 'REB', g: 'Offense' }, { k: 'oreb', label: 'OREB', g: 'Offense' }, { k: 'ast', label: 'AST', g: 'Offense' }, { k: 'tov', label: 'TOV', low: true, g: 'Offense' }, { k: 'paint', label: 'PAINT', g: 'Offense' }, { k: 'fb', label: 'FAST BRK', g: 'Offense' },
    { k: 'oefg', label: 'OPP eFG%', low: true, g: 'Defense' }, { k: 'otpm', label: 'OPP 3PM', low: true, g: 'Defense' }, { k: 'otpp', label: 'OPP 3P%', low: true, g: 'Defense' }, { k: 'ofta', label: 'OPP FTA', low: true, g: 'Defense' }, { k: 'oreba', label: 'OPP REB', low: true, g: 'Defense' }, { k: 'oast', label: 'OPP AST', low: true, g: 'Defense' }, { k: 'otov', label: 'FORCED TOV', g: 'Defense' }, { k: 'opaint', label: 'OPP PAINT', low: true, g: 'Defense' }, { k: 'stl', label: 'STL', g: 'Defense' }, { k: 'blk', label: 'BLK', g: 'Defense' },
  ],
  NFL: [
    { k: 'ppg', label: 'PTS', g: 'Core' }, { k: 'opp', label: 'OPP', low: true, g: 'Core' }, { k: 'ypg', label: 'YDS', g: 'Core' }, { k: 'oypg', label: 'OPP YDS', low: true, g: 'Core' }, { k: 'epa', label: 'EPA', g: 'Core', d: 1, tip: 'Expected points added per game, offense' }, { k: 'oepa', label: 'EPA ALLOWED', low: true, g: 'Core', d: 1 }, { k: 'plays', label: 'PLAYS', g: 'Core' },
    { k: 'pass', label: 'PASS YDS', g: 'Offense' }, { k: 'rush', label: 'RUSH YDS', g: 'Offense' }, { k: 'prate', label: 'PASS %', g: 'Offense' }, { k: 'ypc', label: 'YDS/CARRY', g: 'Offense', d: 2 }, { k: 'fd', label: '1ST DOWNS', g: 'Offense' }, { k: 'to', label: 'GIVEAWAYS', low: true, g: 'Offense' },
    { k: 'opass', label: 'OPP PASS', low: true, g: 'Defense' }, { k: 'orush', label: 'OPP RUSH', low: true, g: 'Defense' }, { k: 'oypc', label: 'OPP Y/C', low: true, g: 'Defense', d: 2 }, { k: 'ofd', label: 'OPP 1ST DN', low: true, g: 'Defense' }, { k: 'sacks', label: 'SACKS', g: 'Defense' }, { k: 'tk', label: 'TAKEAWAYS', g: 'Defense' },
  ],
};
const res = (a: number, b: number) => (a > b ? 'W' : a < b ? 'L' : 'T');
/** Against the spread and over/under, from the closing line stored with each game. */
export function betResult(g: Game, home: boolean): { ats: string | null; ou: string | null; spread: number | null; total: number | null } {
  const c = g.odds?.close, sp = c?.spread, m = (g.hs ?? 0) - (g.as ?? 0), t = (g.hs ?? 0) + (g.as ?? 0);
  const x = sp == null ? null : m + sp;
  return { ats: x == null ? null : x === 0 ? 'P' : x > 0 === home ? 'W' : 'L', ou: c?.total == null ? null : t > c.total ? 'O' : t < c.total ? 'U' : 'P', spread: sp == null ? null : home ? sp : -sp || 0, total: c?.total ?? null };
}
export const teamTable = (l: League, s: number) => cached(`tt:${l}:${s}`, () => {
  const by = new Map<string, TG[]>(), opp = new Map<string, TG[]>();
  for (const x of teamGames(l, s)) if (x.g.stype === 2) { (by.get(x.team) ?? by.set(x.team, []).get(x.team)!).push(x); (opp.get(x.opp) ?? opp.set(x.opp, []).get(x.opp)!).push(x); }
  const rows = [...by].filter(([t]) => teams.has(`${l}:${t}`)).map(([t, a]) => {
    const o = opp.get(t) ?? [], n = a.length, sum = (b: TG[], k: string) => b.reduce((x, y) => x + (y.s[k] ?? 0), 0), tm = (b: TG[], k: string) => b.reduce((x, y) => x + (y.tm[k] ?? 0), 0);
    const v: Record<string, number> = { ppg: a.reduce((x, y) => x + y.pf, 0) / n, opp: a.reduce((x, y) => x + y.pa, 0) / n };
    if (l === 'NBA') {
      const poss = (b: TG[]) => sum(b, 'fga') + 0.44 * sum(b, 'fta') - sum(b, 'oreb') + (tm(b, 'tov') || sum(b, 'tov')), p = (poss(a) + poss(o)) / 2, mins = sum(a, 'min') / 5 / n;
      Object.assign(v, { ortg: (v.ppg * n * 100) / p, drtg: (v.opp * n * 100) / p, pace: ((p / n) * 48) / Math.max(48, mins) });
      v.net = v.ortg - v.drtg;
      for (const [b, x] of [[a, ''], [o, 'o']] as const) {
        v[x + 'efg'] = (100 * (sum(b, 'fgm') + 0.5 * sum(b, 'tpm'))) / sum(b, 'fga'); v[x + 'tpm'] = sum(b, 'tpm') / n; v[x + 'tpp'] = (100 * sum(b, 'tpm')) / sum(b, 'tpa'); v[x + 'fta'] = sum(b, 'fta') / n;
        v[x ? 'oreba' : 'reb'] = sum(b, 'reb') / n; v[x + 'ast'] = sum(b, 'ast') / n; v[x + 'tov'] = (tm(b, 'tov') || sum(b, 'tov')) / n; v[x + 'paint'] = tm(b, 'paint') / n; v[x + 'fb'] = tm(b, 'fb') / n;
      }
      Object.assign(v, { tpa: sum(a, 'tpa') / n, oreb: sum(a, 'oreb') / n, stl: sum(a, 'stl') / n, blk: sum(a, 'blk') / n });
    } else {
      for (const [b, x] of [[a, ''], [o, 'o']] as const) { const ps = tm(b, 'pass') / n, ru = tm(b, 'rush') / n, c = tm(b, 'car'); v[x + 'pass'] = ps; v[x + 'rush'] = ru; v[x + 'ypg'] = ps + ru; v[x + 'epa'] = (tm(b, 'pepa') + tm(b, 'repa')) / n; v[x + 'ypc'] = tm(b, 'rush') / Math.max(1, c); v[x + 'fd'] = tm(b, 'fd') / n; }
      const at = tm(a, 'att'), ca = tm(a, 'car'); Object.assign(v, { plays: (at + ca) / n, prate: (100 * at) / (at + ca), to: tm(a, 'to') / n, sacks: tm(a, 'sacks') / n, tk: tm(o, 'to') / n });
    }
    const w = a.map((x) => res(x.pf, x.pa)), last = w.slice(-10), br = a.map((x) => betResult(x.g, x.home)), cnt = (b: any[], k: string, q: string) => b.filter((x) => x[k] === q).length;
    let st = 1; while (st < w.length && w[w.length - 1 - st] === w.at(-1)) st++;
    return { team: t, w: w.filter((x) => x === 'W').length, l: w.filter((x) => x === 'L').length, t: w.filter((x) => x === 'T').length, l10: `${last.filter((x) => x === 'W').length}-${last.filter((x) => x === 'L').length}`, streak: `${w.at(-1)}${st}`, ats: [cnt(br, 'ats', 'W'), cnt(br, 'ats', 'L'), cnt(br, 'ats', 'P')], ou: [cnt(br, 'ou', 'O'), cnt(br, 'ou', 'U'), cnt(br, 'ou', 'P')], v, rank: {} as Record<string, number> };
  });
  for (const c of COLS[l]) { const s2 = [...rows].sort((x, y) => (c.low ? x.v[c.k] - y.v[c.k] : y.v[c.k] - x.v[c.k])); s2.forEach((x, i) => (x.rank[c.k] = i + 1)); }
  for (const x of rows) for (const k of Object.keys(x.v)) x.v[k] = Math.round(x.v[k] * 100) / 100;
  rows.sort((x, y) => (y.w + y.t / 2) / (y.w + y.l + y.t) - (x.w + x.t / 2) / (x.w + x.l + x.t));
  return { cols: COLS[l], rows };
});

/* ---------- zones ---------- */
export const zoneTable = (l: League, s: number) => cached(`zt:${l}:${s}`, () => {
  const W = l === 'NBA' ? { z: 12, t: 18 } : { pz: 36, rg: 14 }, off = new Map<string, any>(), def = new Map<string, any>(), lg: any = {};
  for (const [k, n] of Object.entries(W)) lg[k] = new Array(n).fill(0);
  for (const x of teamGames(l, s)) for (const [m, t] of [[off, x.team], [def, x.opp]] as const) {
    const o = m.get(t) ?? m.set(t, { n: 0, ...Object.fromEntries(Object.entries(W).map(([k, n]) => [k, new Array(n).fill(0)])) }).get(t)!; o.n++;
    if (x.az) { o.az ??= new Array(6).fill(0); o.an = (o.an ?? 0) + 1; x.az.forEach((v, i) => { o.az[i] += v; if (m === off) (lg.az ??= new Array(6).fill(0))[i] += v; }); if (m === off) lg.an = (lg.an ?? 0) + 1; }
    for (const k of Object.keys(W)) (x as any)[k].forEach((v: number, i: number) => { o[k][i] += v; if (m === off) lg[k][i] += v; });
  }
  // Rank each zone by what it gives up per attempt. 1 = toughest.
  const rank = (m: Map<string, any>, key: string, step: number, val: (a: number[], i: number) => number, asc: boolean) => {
    const n = lg[key].length / step;
    for (const o of m.values()) (o.rk ??= {})[key] = new Array(n).fill(0);
    for (let i = 0; i < n; i++) [...m.values()].sort((a, b) => (asc ? 1 : -1) * (val(a[key], i) - val(b[key], i))).forEach((o, k) => (o.rk[key][i] = k + 1));
  };
  for (const [m, asc] of [[def, true], [off, false]] as const) {
    // Assists are ranked by how many a game, and only once every team has some games read. The seventh rank is everything inside the arc but the rim.
    if (l === 'NBA' && lg.az && [...m.values()].every((o) => o.an)) { const v = (o: any, i: number) => (i === 6 ? o.az[1] + o.az[2] : o.az[i]) / o.an; for (let i = 0; i < 7; i++) [...m.values()].sort((a, b) => (asc ? 1 : -1) * (v(a, i) - v(b, i))).forEach((o, k) => (((o.rk ??= {}).az ??= new Array(7).fill(0))[i] = k + 1)); }
    if (l === 'NBA') for (const k of ['z', 't']) rank(m, k, 2, (a, i) => a[i * 2] / Math.max(1, a[i * 2 + 1]), asc);
    else { rank(m, 'pz', 3, (a, i) => a[i * 3 + 2] / Math.max(1, a[i * 3]), asc); rank(m, 'rg', 2, (a, i) => a[i * 2 + 1] / Math.max(1, a[i * 2]), asc); }
  }
  return { off, def, lg };
});

/** What each NBA defense gives up in every zone a game, to everyone or to one position, each number ranked with 1 allowing the least. The seventh zone is everything inside the arc but the rim. */
interface Allowed { n: number; an: number; z: number[]; az: number[]; rk: Record<'pts' | 'fga' | 'fgp' | 'share' | 'ast' | 'ashare', number[]> }
export const zonesAllowed = (s: number, pos: string) => cached(`za:${s}:${pos}`, () => {
  const by = new Map<string, Allowed>(), lg = { n: 0, an: 0, z: new Array(14).fill(0) as number[], az: new Array(7).fill(0) as number[] }, get = (t: string) => by.get(t) ?? by.set(t, { n: 0, an: 0, z: new Array(14).fill(0), az: new Array(7).fill(0), rk: {} as any }).get(t)!;
  if (pos === 'ALL') for (const [t, o] of zoneTable('NBA', s).def) { const a = get(t); a.n = o.n; a.an = o.an ?? 0; o.z.forEach((v: number, i: number) => (a.z[i] = v)); o.az?.forEach((v: number, i: number) => (a.az[i] = v)); }
  else for (const x of teamGames('NBA', s)) { const a = get(x.opp); a.n++; if (x.az) a.an++; for (const p of byGame.get(x.g.id) ?? []) { if (p.team !== x.team || p.s.dnp || posGroup(players.get(p.p)) !== pos) continue; p.s.z?.forEach((v: number, i: number) => (a.z[i] += v)); if (x.az) p.s.az?.forEach((v: number, i: number) => (a.az[i] += v)); } }
  const all = [...by.values()];
  for (const o of all) { o.z[12] = o.z[2] + o.z[4]; o.z[13] = o.z[3] + o.z[5]; o.az[6] = o.az[1] + o.az[2]; lg.n += o.n; lg.an += o.an; o.z.forEach((v, i) => (lg.z[i] += v)); o.az.forEach((v, i) => (lg.az[i] += v)); }
  const tries = (o: Allowed) => o.z.reduce((q, v, i) => q + (i % 2 && i < 12 ? v : 0), 0), passes = (o: Allowed) => o.az.slice(0, 6).reduce((q, v) => q + v, 0), per = (a: number, b: number) => a / Math.max(1, b);
  const put = (k: keyof Allowed['rk'], v: (o: Allowed, i: number) => number) => { for (const o of all) o.rk[k] = []; for (let i = 0; i < 7; i++) { const x = all.map((o) => v(o, i)); all.forEach((o, j) => (o.rk[k][i] = 1 + x.filter((y) => y < x[j] - 1e-9).length)); } };
  put('pts', (o, i) => per(o.z[i * 2], o.n)); put('fga', (o, i) => per(o.z[i * 2 + 1], o.n)); put('fgp', (o, i) => per(o.z[i * 2], o.z[i * 2 + 1])); put('share', (o, i) => per(o.z[i * 2 + 1], tries(o)));
  // Assists wait until every team has some games read for passers.
  if (all.length && all.every((o) => o.an)) { put('ast', (o, i) => per(o.az[i], o.an)); put('ashare', (o, i) => per(o.az[i], passes(o))); }
  return { by, lg };
});

/* ---------- defense vs position ---------- */
export const DVP_POS = { NBA: ['PG', 'SG', 'SF', 'PF', 'C'], NFL: ['QB', 'RB', 'WR', 'TE'] };
export const DVP_STATS: Record<League, Record<string, string[]>> = {
  NBA: Object.fromEntries(['PG', 'SG', 'SF', 'PF', 'C'].map((p) => [p, ['pts', 'reb', 'ast', 'tpm', 'stl', 'blk', 'pra']])),
  NFL: { QB: ['passYds', 'passTd', 'cmp', 'int', 'rushYds'], RB: ['rushYds', 'rushAtt', 'rec', 'recYds', 'atd'], WR: ['recYds', 'rec', 'tgts', 'atd'], TE: ['recYds', 'rec', 'tgts', 'atd'] },
};
/** What each defense allows to a position, and how that compares with those players' own season averages. */
export const dvp = (l: League, s: number, last = 0) => cached(`dvp:${l}:${s}:${last}`, () => {
  const tg = new Map<string, Game[]>();
  for (const g of leagueGames(l, s)) if (g.state === 'post' && g.stats === 2 && (g.stype === 2 || l === 'NFL')) for (const t of [g.home, g.away]) (tg.get(t) ?? tg.set(t, []).get(t)!).push(g);
  const avg = new Map<string, Record<string, number>>(), rate = (pid: string) => {
    let a = avg.get(pid);
    if (!a) { const pg = (byPlayer.get(pid) ?? []).filter((x) => x.g.season === s && played(x)); a = { n: pg.length }; const m = pg.reduce((q, x) => q + (l === 'NBA' ? x.s.min : 1), 0); for (const mk of marketsFor(l)) a[mk.key] = pg.reduce((q, x) => q + (statValue(l, x.s, mk.key) ?? 0), 0) / Math.max(1, m); avg.set(pid, a); }
    return a;
  };
  const rows = [...tg].filter(([t]) => teams.has(`${l}:${t}`)).map(([t, gs]) => {
    const use = last ? gs.slice(-last) : gs, acc: Record<string, Record<string, { a: number; e: number }>> = {};
    for (const g of use) for (const x of byGame.get(g.id) ?? []) {
      if (x.opp !== t || !played(x)) continue;
      const pos = posGroup(players.get(x.p)), st = DVP_STATS[l][pos];
      if (!st) continue;
      const q = rate(x.p);
      for (const k of st) { const c = ((acc[pos] ??= {})[k] ??= { a: 0, e: 0 }); c.a += statValue(l, x.s, k) ?? 0; c.e += q[k] * (l === 'NBA' ? x.s.min : 1); }
    }
    return { team: t, n: use.length, c: Object.fromEntries(DVP_POS[l].map((p) => [p, Object.fromEntries(DVP_STATS[l][p].map((k) => { const c = acc[p]?.[k]; return [k, { v: c ? r1(c.a / use.length) : null, d: c && c.e > 0 ? r3(c.a / c.e - 1) : null, r: 0 }]; }))])) as Record<string, Record<string, { v: number | null; d: number | null; r: number }>> };
  });
  for (const p of DVP_POS[l]) for (const k of DVP_STATS[l][p]) [...rows].sort((a, b) => (a.c[p][k].d ?? 0) - (b.c[p][k].d ?? 0)).forEach((x, i) => (x.c[p][k].r = i + 1));
  return rows;
});
const COMBO: Record<string, string[]> = { pr: ['pts', 'reb'], pa: ['pts', 'ast'], ra: ['reb', 'ast'], sb: ['stl', 'blk'], rushRec: ['rushYds', 'recYds'], passRush: ['passYds', 'rushYds'], longRec: ['recYds'], longRush: ['rushYds'], longCmp: ['passYds'], passAtt: ['cmp'], fpts: ['pra'] };
export function dvpCell(l: League, team: string, pos: string, mk: string, s = season(l), last = 0): { r: number; d: number | null; v: number | null } | null {
  const row = dvp(l, s, last).find((x) => x.team === team)?.c[pos];
  if (!row) return null;
  if (row[mk]) return row[mk];
  const parts = COMBO[mk]?.map((k) => row[k]).filter(Boolean);
  return parts?.length === COMBO[mk]?.length && parts?.length ? { r: Math.round(parts.reduce((a, x) => a + x.r, 0) / parts.length), d: r3(parts.reduce((a, x) => a + (x.d ?? 0), 0) / parts.length), v: null } : null;
}

/* ---------- opponent ranks ---------- */
const add = (b: TG[], k: 'z' | 't' | 'pz' | 'rg', i: number[]) => b.reduce((q, y) => q + i.reduce((a, j) => a + (y[k][j] ?? 0), 0), 0);
/** Every opponent category for one season, or for each team's last few games. */
const foeRanks = (l: League, s: number, last: number) => cached(`foe:${l}:${s}:${last}`, () => {
  const by = new Map<string, TG[]>(), own = new Map<string, TG[]>();
  for (const x of [...teamGames(l, s)].sort((a, b) => a.g.start - b.g.start)) if (x.g.stype === 2) { (by.get(x.opp) ?? by.set(x.opp, []).get(x.opp)!).push(x); (own.get(x.team) ?? own.set(x.team, []).get(x.team)!).push(x); }
  const T = [...by.keys()].filter((t) => teams.has(`${l}:${t}`)), out: Record<string, number[]> = Object.fromEntries(T.map((t) => [t, []]));
  const V = new Map(T.map((t) => {
    const o = last ? by.get(t)!.slice(-last) : by.get(t)!, a = last ? (own.get(t) ?? []).slice(-last) : own.get(t) ?? [], n = Math.max(1, o.length), sum = (b: TG[], k: string) => b.reduce((q, y) => q + (y.s[k] ?? 0), 0), tm = (b: TG[], k: string) => b.reduce((q, y) => q + (y.tm[k] ?? 0), 0), per = (x: number, y: number) => x / Math.max(1, y);
    if (l === 'NBA') {
      const poss = (b: TG[]) => sum(b, 'fga') + 0.44 * sum(b, 'fta') - sum(b, 'oreb') + (tm(b, 'tov') || sum(b, 'tov')), p = (poss(a) + poss(o)) / 2, mins = sum(a, 'min') / 5 / n;
      return [t, { def: per(o.reduce((q, y) => q + y.pf, 0), p), pace: -((p / n) * 48) / Math.max(48, mins), efg: per(sum(o, 'fgm') + 0.5 * sum(o, 'tpm'), sum(o, 'fga')), paint: tm(o, 'paint') / n, fb: tm(o, 'fb') / n, tpa: sum(o, 'tpa') / n, tpm: sum(o, 'tpm') / n, tpp: per(sum(o, 'tpm'), sum(o, 'tpa')), fta: sum(o, 'fta') / n, reb: sum(o, 'reb') / n, oreb: sum(o, 'oreb') / n, ast: sum(o, 'ast') / n, stl: sum(o, 'stl') / n, blk: sum(o, 'blk') / n, tov: (tm(o, 'tov') || sum(o, 'tov')) / n, ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [`z${i}`, per(add(o, 'z', [i * 2]), add(o, 'z', [i * 2 + 1]))])), ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 8].map((i) => [`t${i}`, per(add(o, 't', [i * 2]), add(o, 't', [i * 2 + 1]))])), ...(() => { const h = o.filter((y) => y.az); return Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [`a${i}`, h.length ? h.reduce((q, y) => q + y.az![i], 0) / h.length : NaN])); })() } as Record<string, number>];
    }
    const pz = (c: number[]) => per(add(o, 'pz', c.map((i) => i * 3 + 2)), add(o, 'pz', c.map((i) => i * 3))), rg = (c: number[]) => per(add(o, 'rg', c.map((i) => i * 2 + 1)), add(o, 'rg', c.map((i) => i * 2)));
    return [t, { def: (tm(o, 'pass') + tm(o, 'rush')) / n, opp: o.reduce((q, y) => q + y.pf, 0) / n, pace: -(tm(a, 'att') + tm(a, 'car')) / n, epa: (tm(o, 'pepa') + tm(o, 'repa')) / n, fd: tm(o, 'fd') / n, sack: -tm(a, 'sacks') / n, tk: tm(o, 'to') / n, pass: tm(o, 'pass') / n, att: tm(o, 'att') / n, ypa: per(tm(o, 'pass'), tm(o, 'att')), d0: pz([0, 1, 2]), d1: pz([3, 4, 5]), d2: pz([6, 7, 8]), d3: pz([9, 10, 11]), s0: pz([0, 3, 6, 9]), s1: pz([1, 4, 7, 10]), s2: pz([2, 5, 8, 11]), rush: tm(o, 'rush') / n, car: tm(o, 'car') / n, ypc: per(tm(o, 'rush'), tm(o, 'car')), r0: rg([2, 3, 4]), r1: rg([1, 5]), r2: rg([0, 6]) } as Record<string, number>];
  }) as [string, Record<string, number>][]);
  // A category with a team missing is left unranked (0) rather than guessed.
  FOE[l].forEach((f, j) => T.some((t) => !Number.isFinite(V.get(t)![f.k])) ? T.forEach((t) => (out[t][j] = 0)) : [...T].sort((a, b) => V.get(a)![f.k] - V.get(b)![f.k]).forEach((t, i) => (out[t][j] = i + 1)));
  return out;
});
/** All opponent ranks a page can filter by: teams, then each position, for every season and for recent form this season. */
export const foe = (l: League) => cached(`foeall:${l}`, () => {
  const s = season(l), mk = marketsFor(l).filter((m) => !m.binary).map((m) => m.key), r: any = {}, p: any = {}, T = [...teams.values()].filter((t) => t.league === l).map((t) => t.abbr), P = l === 'NBA' ? DVP_POS.NBA : ['QB', 'RB', 'WR', 'TE'];
  for (const y of new Set(leagueGames(l, s).concat(leagueGames(l, s - 1), leagueGames(l, s - 2)).map((g) => g.season))) for (const w of y === s ? WINS[l] : [0]) {
    (r[y] ??= {})[w] = foeRanks(l, y, w);
    (p[y] ??= {})[w] = Object.fromEntries(P.map((q) => [q, Object.fromEntries(T.map((t) => [t, mk.map((m) => dvpCell(l, t, q, m, y, w)?.r ?? 0)]))]));
  }
  return { mk, r, p };
});

/* ---------- matchup grade ---------- */
/** The team-level number that matters for each market. `inv` marks columns where rank 1 helps the over. */
const ALLOW: Record<League, Record<string, [string, boolean?]>> = {
  NBA: { pts: ['drtg'], reb: ['oreba'], ast: ['oast'], tpm: ['otpm'], stl: ['tov'], blk: ['paint', true] },
  NFL: { passYds: ['opass'], cmp: ['opass'], passAtt: ['opass'], passTd: ['opass'], longCmp: ['opass'], int: ['tk', true], rushYds: ['orush'], rushAtt: ['orush'], longRush: ['oypc'], recYds: ['opass'], rec: ['opass'], tgts: ['opass'], longRec: ['opass'], atd: ['opp'], kpts: ['opp'], fgm: ['opp'], xpm: ['opp'] },
};
const avgN = (a: (number | null | undefined)[]) => { const b = a.filter((x): x is number => x != null); return b.length ? b.reduce((x, y) => x + y, 0) / b.length : null; };
/** How well a player's own shot or target locations suit each defense, as a 0-100 percentile across the league. */
const fit = (l: League, pid: string, opp: string, run: boolean) => {
  const all = cached(`fit:${l}:${pid}:${run}`, () => {
    const s = season(l), z = zoneTable(l, s), p = players.get(pid), key = l === 'NBA' ? 'z' : run ? 'rg' : p?.pos === 'QB' ? 'pz' : 'rz', dk = l === 'NBA' ? 'z' : run ? 'rg' : 'pz', st = l === 'NBA' || run ? 2 : 3, n = l === 'NBA' ? 12 : run ? 14 : 36, me = new Array(n).fill(0);
    for (const x of byPlayer.get(pid) ?? []) if (x.g.season === s && played(x)) x.s[key]?.forEach((v: number, i: number) => (me[i] += v));
    // Attempts sit at a different offset in each table: [made, tried], [tries, catches, yards] and [carries, yards].
    const tries = (a: number[], i: number) => a[i * st + (l === 'NBA' ? 1 : 0)], gain = (a: number[], i: number) => a[i * st + (l === 'NBA' ? 0 : st - 1)] * (l === 'NBA' && i > 2 ? 1.5 : 1);
    let tot = 0; for (let i = 0; i < n / st; i++) tot += tries(me, i);
    if (tot < (l === 'NBA' ? 60 : 20)) return null;
    const r = [...z.def].map(([t, d]) => { let e = 0; for (let i = 0; i < n / st; i++) e += (tries(me, i) / tot) * (gain(d[dk], i) / Math.max(1, tries(d[dk], i))); return [t, e] as const; }).sort((a, b) => a[1] - b[1]);
    return new Map(r.map(([t], i) => [t, Math.round((100 * i) / Math.max(1, r.length - 1))]));
  });
  return all?.get(opp) ?? null;
};
export interface Grade { s: number; pos: number | null; team: number | null; pace: number | null; fit: number | null }
/** 0 is the hardest possible matchup for an over and 100 the easiest. Four plain ranks, averaged with fixed weights. */
export function grade(l: League, pid: string, opp: string, mk: string): Grade | null {
  const p = players.get(pid), base = mk.split('.').pop()!, n = l === 'NBA' ? 30 : 32; if (!p) return null;
  const row = teamTable(l, season(l)).rows.find((x) => x.team === opp), q = (r: number | undefined, inv = false) => (r == null ? null : Math.round((100 * (inv ? n - r : r - 1)) / (n - 1)));
  const d = dvpCell(l, opp, posGroup(p), base), parts = marketsFor(l).find((x) => x.key === base)?.stats ?? [base];
  const g = { pos: d ? q(d.r) : null, team: avgN(parts.map((k) => { const a = ALLOW[l][k]; return a ? q(row?.rank[a[0]], a[1]) : null; })), pace: l === 'NBA' ? q(row?.rank.pace, true) : null, fit: l === 'NBA' ? (parts.some((k) => k === 'pts' || k === 'tpm') ? fit(l, pid, opp, false) : null) : /rush/i.test(base) ? fit(l, pid, opp, true) : /rec|tgt|pass|cmp/i.test(base) ? fit(l, pid, opp, false) : null };
  if (g.pos == null && g.team == null) return null;
  const W = [[g.pos, 0.45], [g.team, 0.2], [g.pace, 0.15], [g.fit, 0.2]] as const, w = W.reduce((a, x) => a + (x[0] == null ? 0 : x[1]), 0);
  return { ...g, team: g.team == null ? null : Math.round(g.team), s: Math.round(W.reduce((a, x) => a + (x[0] ?? 0) * x[1], 0) / w) };
}
/** A player's two most used shot zones or target depths, with this defense's rank against each. */
const spots = (l: League, pid: string, opp: string) => cached(`sp:${l}:${pid}:${opp}`, () => {
  if (l !== 'NBA') return [];
  const s = season(l), z = zoneTable(l, s).def.get(opp), me = new Array(12).fill(0); for (const x of byPlayer.get(pid) ?? []) if (x.g.season === s && played(x)) x.s.z?.forEach((v: number, i: number) => (me[i] += v));
  const tot = me.reduce((a, x, i) => a + (i % 2 ? x : 0), 0); if (tot < 40 || !z) return [];
  return [0, 1, 2, 3, 4, 5].map((i) => [i, Math.round((100 * me[i * 2 + 1]) / tot), z.rk.z[i]]).sort((a, b) => b[1] - a[1]).slice(0, 2);
});
/** Days off before a game. 0 is a back-to-back. */
export const restMap = (l: League) => cached(`rest:${l}`, () => { const m = new Map<string, number>(), t = new Map<string, number>(); for (const g of [...games.values()].filter((x) => x.league === l && x.state !== 'off').sort((a, b) => a.start - b.start)) for (const k of [g.home, g.away]) { const x = t.get(k); if (x) m.set(`${g.id}|${k}`, Math.min(9, Math.round((g.start - x) / DAY) - 1)); t.set(k, g.start); } return m; });
/** Regulars who are ruled out right now. */
export const outNow = (l: League, t: string) => cached(`us:out:${l}:${t}`, () => usage(l, t).filter((u: any) => u.inj && /out|reserve|suspen/i.test(u.inj.status) && (l === 'NBA' ? u.v.min >= 20 : u.v.snapPct >= 45)).map((u) => u.id));

/* ---------- props board ---------- */
export const hits = (l: League, pg: PG[], mk: string, line: number) => {
  let o = 0, u = 0, n = 0;
  for (const x of pg) { const v = statValue(l, x.s, mk); if (v == null) continue; n++; if (v > line) o++; else if (v < line) u++; }
  return n ? { o, u, n } : null;
};
export interface BookQ { b: string; l: number; o: number | null; u: number | null; l0: number | null; o0: number | null; u0: number | null; ts: number }
export function priceRow(l: League, pid: string, opp: string, mk: string, ls: Line[]) {
  // Main line: the number most books hang, DraftKings first on ties.
  const c = new Map<number, number>(); for (const x of ls) c.set(x.line, (c.get(x.line) ?? 0) + (x.book === 'DraftKings' ? 1.5 : 1));
  const line = [...c].sort((a, b) => b[1] - a[1])[0][0];
  const T = trained(l), pr = MODELED[l].includes(mk) ? T.model.project(pid, opp, mk) : null, side1 = (w: { over: number; under: number }) => w.over / Math.max(1e-6, w.over + w.under);
  // Chance of the over at any line, for a given expected value. Lets us compare books that hang different numbers.
  const at_ = (mu: number, ln: number) => side1(winProb(mk, mu, pr!.variance * Math.max(0.2, mu / Math.max(0.1, pr!.mean)), ln));
  const implied = (x: Line): number | null => { const p = noVig(x.o, x.u)?.over; if (p == null || !pr || p < 0.03 || p > 0.97) return null; let lo = 0.02, hi = Math.max(4, x.line * 3 + 6); for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (at_(m, x.line) < p) lo = m; else hi = m; } return (lo + hi) / 2; };
  const mus = ls.map((x) => ({ b: x.book, mu: implied(x), p: noVig(x.o, x.u)?.over ?? null, l: x.line })), avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  /** Market's fair chance of the over at a line: the average of every book, the one being judged included. */
  const fair = (ln: number): number | null => {
    const m = avg(mus.filter((x) => x.mu != null).map((x) => x.mu!)); if (m != null) return at_(m, ln);
    return avg(mus.filter((x) => x.l === ln && x.p != null).map((x) => x.p!));
  };
  const mkt = fair(line), pair = mk !== 'atd', model = pr ? side1(winProb(mk, pr.mean, pr.variance, line)) : null, final = mkt == null ? null : model != null ? blend(T.calib, model, mkt) : mkt;
  const best = (side: 'o' | 'u') => {
    let r: { b: string; l: number; a: number; ev: number | null; p: number | null } | null = null;
    for (const x of ls) {
      const a = x[side]; if (a == null) continue;
      const ref = fair(x.line);
      let p: number | null = null;
      if (pair && ref != null) { const po = pr ? blend(T.calib, side1(winProb(mk, pr.mean, pr.variance, x.line)), ref) : ref; p = side === 'o' ? po : 1 - po; }
      const e = p == null ? null : ev(p, a), better = !r || (e != null && r.ev != null ? e > r.ev : e != null && r.ev == null ? true : x.line === r.l && (toDecimal(a) ?? 0) > (toDecimal(r.a) ?? 0));
      if (better) r = { b: x.book, l: x.line, a, ev: e == null ? null : r3(e), p: p == null ? null : r3(p) };
    }
    return r;
  };
  return { line, mkt: mkt == null ? null : r3(mkt), model: model == null ? null : r3(model), final: final == null ? null : r3(final), proj: pr ? r1(pr.mean) : null, sd: pr ? r1(Math.sqrt(pr.variance)) : null, pmin: pr?.min ? r1(pr.min) : null, oppF: pr ? r3(pr.opp) : null, over: best('o'), under: best('u'), books: ls.map((x): BookQ => ({ b: x.book, l: x.line, o: x.o, u: x.u, l0: x.l0, o0: x.o0, u0: x.u0, ts: x.ts })) };
}
export const upcomingFor = (l: League, team: string): Game | null => cached(`up:${l}:${team}`, () => { let b: Game | null = null; for (const g of games.values()) if (g.league === l && (g.state === 'pre' || g.state === 'in') && (g.home === team || g.away === team) && g.start > Date.now() - 6 * 3600e3 && (!b || g.start < b.start)) b = g; return b; });

export const board = (l: League) => cached(`board:${l}`, () => {
  const s = season(l), out: any[] = [], gs = new Map<string, Game>(), rm = restMap(l);
  for (const [k, mk] of lines) {
    const i = k.indexOf('|'), g = games.get(k.slice(0, i));
    if (!g || g.league !== l || g.state !== 'pre' || g.start < Date.now() - 3600e3) continue;
    const pid = k.slice(i + 1), p = players.get(pid);
    if (!p || !p.roster || (p.team !== g.home && p.team !== g.away)) continue;
    gs.set(g.id, g);
    const home = p.team === g.home, opp = home ? g.away : g.home, all = (byPlayer.get(pid) ?? []).filter(played), cur = all.filter((x) => x.g.season === s);
    for (const [m, ls] of Object.entries(mk)) {
      const q = priceRow(l, pid, opp, m, ls), h = (a: PG[]) => { const x = hits(l, a, m, q.line); return x ? [x.o, x.u, x.n] : null; };
      const vals = all.slice(-10).map((x) => statValue(l, x.s, m)), d = dvpCell(l, opp, posGroup(p), m.split('.').pop()!);
      const av = cur.map((x) => statValue(l, x.s, m)).filter((v): v is number => v != null);
      let st = 0; for (let j = all.length - 1; j >= 0; j--) { const v = statValue(l, all[j].s, m); if (v == null || v === q.line) break; const sg = v > q.line ? 1 : -1; if (!st) st = sg; else if (Math.sign(st) === sg) st += sg; else break; }
      out.push({ g: g.id, p: pid, m, ...q, l5: h(all.slice(-5)), l10: h(all.slice(-10)), l15: h(all.slice(-15)), l20: h(all.slice(-20)), l30: h(all.slice(-30)), ls: h(all.filter((x) => x.g.season === s - 1)), ven: h(cur.filter((x) => x.home === home)), sz: h(cur), h2h: h(all.filter((x) => x.opp === opp).slice(-8)), avg: av.length ? r1(av.reduce((a, b) => a + b, 0) / av.length) : null, vals, d: d ? [d.r, d.d] : null, st, home, opp, med: av.length ? [...av].sort((a, b) => a - b)[av.length >> 1] : null, gr: grade(l, pid, opp, m), sp: spots(l, pid, opp), rest: rm.get(`${g.id}|${p.team}`) ?? null, orest: rm.get(`${g.id}|${opp}`) ?? null, miss: outNow(l, p.team).filter((x) => x !== pid).length, omiss: outNow(l, opp).length });
    }
  }
  const ps: Record<string, any> = {}; for (const r of out) ps[r.p] ??= { ...cardP(r.p), mins: (() => { const a = (byPlayer.get(r.p) ?? []).filter(played).slice(-10); return a.length ? r1(a.reduce((x, y) => x + (y.s.min ?? y.s.snaps ?? 0), 0) / a.length) : null; })() };
  const tt = new Map(teamTable(l, s).rows.map((x) => [x.team, x]));
  for (const t of new Set(Object.values(ps).map((p: any) => p.team as string))) for (const u of usage(l, t)) if (ps[u.id]) ps[u.id].usg = (u.v as any).usg ?? (u.v as any).tshare ?? null;
  for (const id of Object.keys(ps)) {
    const a = (byPlayer.get(id) ?? []).filter((x) => x.g.season === s && played(x)), w = (b: PG[]) => (b.length ? b.reduce((q, x) => q + (l === 'NBA' ? x.s.min : x.s.snapPct ?? 0), 0) / b.length : null), m5 = w(a.slice(-5)), m = w(a), k = l === 'NBA' ? 'z' : players.get(id)?.pos === 'QB' ? 'pz' : 'rz', me = new Array(l === 'NBA' ? 6 : 4).fill(0);
    for (const x of a) x.s[k]?.forEach((v: number, i: number) => { if (l === 'NBA') { if (i % 2) me[i >> 1] += v; } else if (i % 3 === 0) me[Math.floor(i / 9)] += v; });
    const tot = me.reduce((q, x) => q + x, 0);
    ps[id].mt = a.length >= 8 && m5 != null ? r1(m5 - m!) : null; ps[id].st = l === 'NBA' ? a.at(-1)?.s.st ?? null : null; const as = l === 'NBA' ? a.reduce((q, x) => { x.s.az?.forEach((v: number, i: number) => (q[i] += v)); return q; }, new Array(6).fill(0) as number[]) : [], at = as.reduce((q, x) => q + x, 0); ps[id].as = at >= 20 ? as.map((x) => Math.round((100 * x) / at)) : null; ps[id].zs = tot >= (l === 'NBA' ? 40 : 15) ? me.map((x) => Math.round((100 * x) / tot)) : null;
  }
  const tr = Object.fromEntries([...new Set(out.flatMap((r) => [r.opp, ps[r.p].team]))].map((t) => { const x = tt.get(t); return [t, x ? { def: x.rank[l === 'NBA' ? 'drtg' : 'oypg'], off: x.rank[l === 'NBA' ? 'ortg' : 'ypg'], pace: x.rank[l === 'NBA' ? 'pace' : 'plays'] } : null]; }));
  return { rows: out, players: ps, teams: tr, games: [...gs.values()].sort((a, b) => a.start - b.start).map(gameCard) };
});

/* ---------- trends ---------- */
/** Lower bound of the true rate, so 6 for 6 does not outrank 18 for 20. */
const wilson = (w: number, n: number) => { const z = 1.28, p = w / n; return (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) / (1 + (z * z) / n); };
const impliedP = (a: number | null) => { const d = toDecimal(a); return d ? 1 / d : null; };
/** For every prop on the board, the strongest streak that also applies to tonight's situation. */
export const trends = (l: League) => cached(`tr:${l}`, () => {
  const b = board(l), s = season(l), rest = restMap(l), out: any[] = [], n = l === 'NBA' ? 30 : 32, few = l === 'NBA' ? 5 : 4;
  for (const r of b.rows as any[]) {
    if (r.m.includes('.') || marketsFor(l).find((x) => x.key === r.m)?.binary || r.m === 'atd') continue;
    const p = players.get(r.p)!, g = games.get(r.g)!, all = (byPlayer.get(r.p) ?? []).filter(played), cur = all.filter((x) => x.g.season === s), sp = g.odds?.close?.spread, fav = sp == null || sp === 0 ? null : (sp < 0) === r.home, rt = rest.get(`${g.id}|${p.team}`), pos = posGroup(p), tier = r.d ? (r.d[0] <= n / 3 ? 'top' : r.d[0] > (2 * n) / 3 ? 'low' : null) : null;
    const C: [string, PG[], string?][] = [['l10', all.slice(-10)], ['l20', all.slice(-20)], [r.home ? 'home' : 'away', cur.filter((x) => x.home === r.home).slice(-12)], ['h2h', all.filter((x) => x.opp === r.opp).slice(-6)]];
    if (fav != null) C.push([fav ? 'fav' : 'dog', cur.filter((x) => { const q = betResult(x.g, x.home).spread; return q != null && q < 0 === fav && q !== 0; }).slice(-12)]);
    if (l === 'NBA' && rt === 0) C.push(['b2b', cur.filter((x) => rest.get(`${x.g.id}|${x.team}`) === 0)]);
    if (tier) C.push([tier, cur.filter((x) => { const c = dvpCell(l, x.opp, pos, r.m); return c && (tier === 'top' ? c.r <= n / 3 : c.r > (2 * n) / 3); }).slice(-12)]);
    for (const o of outNow(l, p.team)) { if (o === r.p) continue; const on = (byPlayer.get(o) ?? []).filter((x) => x.g.season === s && x.team === p.team && played(x)), first = on[0]?.g.start ?? Infinity, ids = new Set(on.map((x) => x.g.id)); C.push(['wo', cur.filter((x) => x.team === p.team && x.g.start >= first && !ids.has(x.g.id)).slice(-12), o]); }
    for (const side of ['over', 'under'] as const) {
      const q = r[side]; if (!q || q.a == null || q.l !== r.line) continue; const imp = impliedP(q.a)!; let best: any = null;
      for (const [k, a, who] of C) {
        const v = a.map((x) => statValue(l, x.s, r.m)).filter((x): x is number => x != null), w = v.filter((x) => (side === 'over' ? x > r.line : x < r.line)).length;
        if (v.length < (k === 'h2h' ? 5 : k === 'l10' ? 10 : k === 'l20' ? 18 : few) || w / v.length < (k === 'l20' ? 0.75 : 0.8)) continue;
        const sc = wilson(w, v.length) - imp; if (!best || sc > best.sc) best = { sc, k, who, w, n: v.length, v, avg: r1(v.reduce((x, y) => x + y, 0) / v.length) };
      }
      if (best) out.push({ g: r.g, p: r.p, m: r.m, side, line: r.line, a: q.a, b: q.b, ev: q.ev, imp: r3(imp), gr: r.gr?.s ?? null, l10: r.l10, sz: r.sz, ...best, who: best.who ? cardP(best.who).name : null, sc: r3(best.sc) });
    }
  }
  const seen = new Map<string, number>(); out.sort((a, c) => c.sc - a.sc);
  const list = out.filter((x) => { const c = seen.get(x.p) ?? 0; seen.set(x.p, c + 1); return c < 2; }).slice(0, 160);
  return { list, players: Object.fromEntries(list.map((x) => [x.p, b.players[x.p]])), games: b.games, total: out.length };
});

/* ---------- games ---------- */
export function gameCard(g: Game) {
  const inj = (t: string) => { const a = roster(g.league, t).filter((p) => p.inj && /out|reserve|doubt|suspen/i.test(p.inj.status)); return a.length; };
  return { id: g.id, league: g.league, start: g.start, state: g.state, season: g.season, stype: g.stype, week: g.week, home: g.home, away: g.away, hs: g.hs, as: g.as, odds: g.odds, detail: g.j.detail ?? null, period: g.j.period ?? 0, clock: g.j.clock ?? null, venue: g.j.venue ?? null, tv: g.j.tv ?? [], note: g.j.note ?? null, q: g.j.q ?? null, homeRec: g.j.homeRec ?? null, awayRec: g.j.awayRec ?? null, out: g.state === 'post' ? null : { home: inj(g.home), away: inj(g.away) }, wx: g.league === 'NFL' && g.j.roof === 'outdoors' ? { temp: g.j.wx?.temp ?? g.j.temp, wind: g.j.wx?.wind ?? g.j.wind, rain: g.j.wx?.rain ?? null } : null, roof: g.j.roof ?? null };
}
export const roster = (l: League, t: string) => (cached(`ros:${l}`, () => { const m = new Map<string, any[]>(); for (const p of players.values()) if (p.league === l && p.roster) (m.get(p.team) ?? m.set(p.team, []).get(p.team)!).push(p); return m; }).get(t) ?? []) as NonNullable<ReturnType<typeof players.get>>[];

export function teamForm(l: League, t: string, n = 10, before = Infinity) {
  const a: Game[] = []; for (const g of games.values()) if (g.league === l && g.state === 'post' && g.hs != null && g.start < before && (g.home === t || g.away === t)) a.push(g);
  return a.sort((x, y) => y.start - x.start).slice(0, n).map((g) => { const home = g.home === t, br = betResult(g, home); return { id: g.id, start: g.start, home, opp: home ? g.away : g.home, pf: home ? g.hs : g.as, pa: home ? g.as : g.hs, ...br }; });
}
/** Season share of shots, assists or targets, plus how the share moves when a teammate sits. */
export const usage = (l: League, t: string) => cached(`us:${l}:${t}`, () => {
  const s = season(l), list = roster(l, t).map((p) => ({ p, a: (byPlayer.get(p.id) ?? []).filter((x) => x.g.season === s && x.team === t && played(x)) })).filter((x) => x.a.length);
  const m = (a: PG[], k: string) => r1(a.reduce((q, x) => q + (x.s[k] ?? 0), 0) / a.length);
  return list.map(({ p, a }) => {
    const base = { ...cardP(p.id), gp: a.length };
    if (l === 'NFL') { const k = ['snapPct', 'tshare', 'tgts', 'rec', 'recYds', 'rushAtt', 'rushYds', 'passYds', 'atd', 'rzt', 'rzc']; return { ...base, v: Object.fromEntries(k.map((f) => [f, m(a, f)])) }; }
    let own = 0, tm = 0, mins = 0;
    for (const x of a) { mins += x.s.min; own += x.s.fga + 0.44 * x.s.fta + x.s.tov; for (const y of byGame.get(x.g.id) ?? []) if (y.team === t && !y.s.dnp) tm += (y.s.fga ?? 0) + 0.44 * (y.s.fta ?? 0) + (y.s.tov ?? 0); }
    const gm = a.reduce((q, x) => q + (byGame.get(x.g.id) ?? []).reduce((w, y) => w + (y.team === t && !y.s.dnp ? y.s.min : 0), 0) / 5, 0);
    return { ...base, v: { min: m(a, 'min'), usg: r1((100 * own * gm) / (mins * tm)), pts: m(a, 'pts'), reb: m(a, 'reb'), ast: m(a, 'ast'), fga: m(a, 'fga'), tpa: m(a, 'tpa'), fta: m(a, 'fta') } };
  }).sort((x: any, y: any) => (l === 'NBA' ? y.v.min - x.v.min : y.v.snapPct - x.v.snapPct));
});

/* ---------- player ---------- */
/** Everyone on a team, regulars first, with this season's averages. Players who have not appeared yet are listed with none. */
export const squad = (l: League, t: string) => cached(`sq:${l}:${t}`, () => {
  const v = new Map(leaders(l, season(l)).map((x: any) => [x.id, x])), key = l === 'NBA' ? 'min' : 'snapPct';
  return roster(l, t).map((p) => { const x: any = v.get(p.id); return { ...cardP(p.id), gp: x?.gp ?? 0, v: x?.v ?? null }; }).sort((a, b) => (b.v?.[key] ?? -1) - (a.v?.[key] ?? -1) || a.name.localeCompare(b.name));
});
/** Everyone on a team's injury report, biggest role first, with the full note ESPN's reporters wrote. */
const report = (l: League, t: string) => squad(l, t).filter((p) => p.inj).map((p) => ({ ...p, more: players.get(p.id)!.inj!.more ?? null }));

export function playerView(id: string) {
  const p = players.get(id); if (!p) return null;
  const l = p.league, s = season(l), all = byPlayer.get(id) ?? [], pl = all.filter(played), up = p.roster ? upcomingFor(l, p.team) : null;
  // Regular teammates this season, so "without X" filters use real absences.
  const regular = roster(l, p.team).filter((m) => m.id !== id && (l === 'NBA' || ['QB', 'RB', 'WR', 'TE'].includes(m.pos))).map((m) => { const a = (byPlayer.get(m.id) ?? []).filter((x) => x.g.season === s && x.team === p.team && played(x)); return { m, a, w: a.reduce((q, x) => q + (l === 'NBA' ? x.s.min : x.s.snapPct ?? 0), 0) / Math.max(1, a.length) }; }).filter((x) => x.a.length >= (l === 'NBA' ? 5 : 3) && x.w >= (l === 'NBA' ? 10 : 30)).sort((a, b) => b.w - a.w).slice(0, 14);
  // Anyone hurt who has ever played for this team in our records can be filtered out too, even if they have missed the whole season. `x` keeps them off the lists of regulars.
  const hurt = roster(l, p.team).filter((m) => m.id !== id && m.inj && (l === 'NBA' || ['QB', 'RB', 'WR', 'TE'].includes(m.pos)) && !regular.some((x) => x.m.id === m.id) && (byPlayer.get(m.id) ?? []).some((x) => x.team === p.team && played(x))).slice(0, 10).map((m) => ({ m, a: [] as PG[], w: 0, x: 1 }));
  const mates: { m: (typeof regular)[number]['m']; a: PG[]; w: number; x?: number }[] = [...regular, ...hurt];
  const mg = mates.map(({ m }) => { const a = (byPlayer.get(m.id) ?? []).filter((x) => x.team === p.team), on = new Set(a.filter(played).map((x) => x.g.id)); return { on, first: a[0]?.g.start ?? Infinity }; });
  const prevStart = new Map<string, number>(); { const t = new Map<string, number>(); for (const g of leagueGames(l, s).concat(leagueGames(l, s - 1), leagueGames(l, s - 2)).sort((a, b) => a.start - b.start)) if (g.state === 'post') for (const k of [g.home, g.away]) { const x = t.get(k); if (x) prevStart.set(`${g.id}|${k}`, x); t.set(k, g.start); } }
  const seen = new Map<string, number>(), nextStart = new Map<string, number>(); for (const g of leagueGames(l, s).concat(leagueGames(l, s - 1), leagueGames(l, s - 2)).sort((a, b) => b.start - a.start)) if (g.state !== 'off') for (const k of [g.home, g.away]) { const x = seen.get(k); if (x) nextStart.set(`${g.id}|${k}`, x); seen.set(k, g.start); }
  const share = (x: PG) => { if (l !== 'NBA' || !x.s.min) return null; let tm = 0, mins = 0; for (const y of byGame.get(x.g.id) ?? []) if (y.team === x.team && !y.s.dnp) { tm += (y.s.fga ?? 0) + 0.44 * (y.s.fta ?? 0) + (y.s.tov ?? 0); mins += y.s.min ?? 0; } return tm ? r1((100 * (x.s.fga + 0.44 * x.s.fta + x.s.tov) * (mins / 5)) / (x.s.min * tm)) : null; };
  const logs = pl.map((x) => {
    const g = x.g, c: Record<string, any> = {}, lm = lines.get(`${g.id}|${id}`);
    if (lm) for (const mk of Object.keys(lm)) { const y = closing(g.id, id, mk)!; c[mk] = [y.line, y.o, y.u, y.l0]; }
    const pf = x.home ? g.hs! : g.as!, pa = x.home ? g.as! : g.hs!, prev = prevStart.get(`${g.id}|${x.team}`), nxt = nextStart.get(`${g.id}|${x.team}`), br = betResult(g, x.home);
    return { g: g.id, t: g.start, sn: g.season, st: g.stype, wk: g.week, tm: x.team, opp: x.opp, h: x.home ? 1 : 0, pf, pa, sp: br.spread, tot: br.total, rest: prev ? Math.min(9, Math.round((g.start - prev) / DAY) - 1) : null, nx: nxt ? Math.min(9, Math.round((nxt - g.start) / DAY) - 1) : null, rf: l === 'NFL' ? (/out|open/.test(g.j.roof ?? '') ? 1 : g.j.roof ? 0 : null) : undefined, out: x.team === p.team ? mg.flatMap((m, i) => (g.start >= m.first && !m.on.has(g.id) ? [i] : [])) : [], na: x.team === p.team ? mg.flatMap((m, i) => (g.start < m.first ? [i] : [])) : mg.map((_, i) => i), s: x.s, c, u: share(x) };
  });
  const opp = up ? (up.home === p.team ? up.away : up.home) : null, cur = pl.filter((x) => x.g.season === s), pg5 = posGroup(p);
  // Ranks of every opponent in each season, so past games can be filtered by how good the defense was.
  const MK = marketsFor(l).filter((m) => !m.binary).map((m) => m.key), ranks = Object.fromEntries([...new Set(pl.map((x) => x.g.season))].map((q) => { const tt = new Map(teamTable(l, q).rows.map((x) => [x.team, x.rank])); return [q, Object.fromEntries([...new Set(pl.filter((x) => x.g.season === q).map((x) => x.opp))].map((t) => { const k = tt.get(t); return [t, { def: k?.[l === 'NBA' ? 'drtg' : 'oypg'] ?? null, pace: k?.[l === 'NBA' ? 'pace' : 'plays'] ?? null, dvp: Object.fromEntries(MK.map((m) => [m, dvpCell(l, t, pg5, m, q)?.r]).filter((x) => x[1])) }]; }))]; }));
  const ld = leaders(l, s).filter((x: any) => { const q = players.get(x.id); return q && posGroup(q) === pg5 && (l === 'NBA' ? x.v.min >= 12 : x.v.snaps >= 12); }), mine = ld.find((x: any) => x.id === id), pctl = mine ? Object.fromEntries((DVP_STATS[l][pg5] ?? []).filter((k) => mine.v[k] != null).map((k) => [k, Math.round((100 * ld.filter((x: any) => (x.v[k] ?? 0) < mine.v[k]).length) / Math.max(1, ld.length - 1))])) : null;
  const lm = up ? lines.get(`${up.id}|${id}`) : undefined;
  const props = up && lm && up.state !== 'post' ? Object.entries(lm).map(([m, ls]) => ({ m, ...priceRow(l, id, opp!, m, ls), d: (() => { const d = dvpCell(l, opp!, posGroup(p), m.split('.').pop()!); return d ? [d.r, d.d] : null; })() })) : [];
  const T = trained(l), projs = opp ? Object.fromEntries(MODELED[l].map((m) => { const q = T.model.project(id, opp, m); return [m, q ? { mean: r1(q.mean), sd: r1(Math.sqrt(q.variance)), min: q.min ? r1(q.min) : null, opp: r3(q.opp), base: r1(q.base) } : null]; }).filter((x) => x[1])) : {};
  const alts = up ? (db.prepare('SELECT book,j,ts FROM alts WHERE game=? AND player=?').all(up.id, id) as any[]).map((a) => ({ b: a.book, ts: a.ts, m: JSON.parse(a.j) })) : [];
  const zs = zoneTable(l, s), pos = posGroup(p), agg = (k: string, n: number, a: PG[]) => a.reduce((q, x) => { x.s[k]?.forEach((v: number, i: number) => (q[i] += v)); return q; }, new Array(n).fill(0));
  const dRow = opp ? dvp(l, s).find((x) => x.team === opp)?.c[pos] ?? null : null, dRow10 = opp ? dvp(l, s, l === 'NBA' ? 10 : 4).find((x) => x.team === opp)?.c[pos] ?? null : null;
  return {
    player: { ...cardP(id), league: l, jersey: p.jersey, ht: p.ht, age: p.age, exp: p.exp, roster: p.roster, depth: p.depth, inj: p.inj }, season: s, game: up ? gameCard(up) : null, opp, home: up ? up.home === p.team : null,
    ranks, pctl, peers: ld.length, grades: opp ? Object.fromEntries(MODELED[l].map((m) => [m, grade(l, id, opp, m)]).filter((x) => x[1])) : {}, tonight: up ? { rest: restMap(l).get(`${up.id}|${p.team}`) ?? null, home: up.home === p.team, sp: up.odds?.close?.spread == null ? null : up.home === p.team ? up.odds.close.spread : -up.odds.close.spread } : null,
    mates: mates.map((x) => ({ ...cardP(x.m.id), w: r1(x.w), ...(x.x ? { x: 1 } : {}) })), logs, props, projs, alts, squad: { me: squad(l, p.team), opp: opp ? squad(l, opp) : [] }, hurt: { me: report(l, p.team), opp: opp ? report(l, opp) : [] },
    zones: l === 'NBA' ? { z: agg('z', 12, cur), t: agg('t', 18, cur), az: agg('az', 6, cur), an: cur.filter((x) => x.s.az).length, n: cur.length, opp: opp ? zs.def.get(opp) ?? null : null, lg: zs.lg, vs: opp ? Object.fromEntries(['ALL', ...(DVP_POS.NBA.includes(pos) ? [pos] : [])].map((k) => { const x = zonesAllowed(s, k), o = x.by.get(opp); return [k, o ? { ...o, lg: x.lg, of: x.by.size } : null]; }).filter((x) => x[1])) : null } : { pz: agg(p.pos === 'QB' ? 'pz' : 'rz', 36, cur), rg: agg('rg', 14, cur), n: cur.length, opp: opp ? zs.def.get(opp) ?? null : null, lg: zs.lg },
    dvp: dRow ? { pos, season: dRow, last: dRow10 } : null, usage: usage(l, p.team).slice(0, 12), similar: opp ? similar(id, opp) : [],
    oppTeam: opp ? teamTable(l, s).rows.find((x) => x.team === opp) ?? null : null, cols: COLS[l],
  };
}
/** Players in the same role (same position, closest per-game profile) and what they did against this opponent. */
function similar(id: string, opp: string) {
  const me = players.get(id)!, l = me.league, s = season(l), K = l === 'NBA' ? ['min', 'pts', 'reb', 'ast', 'tpm', 'fga'] : ['snapPct', 'tgts', 'recYds', 'rushAtt', 'rushYds', 'passYds'];
  const prof = cached(`prof:${l}`, () => { const m = new Map<string, number[]>(); for (const [pid, a] of byPlayer) { if (players.get(pid)?.league !== l) continue; const c = a.filter((x) => x.g.season === s && played(x)); if (c.length >= (l === 'NBA' ? 6 : 4)) m.set(pid, K.map((k) => c.reduce((q, x) => q + (x.s[k] ?? 0), 0) / c.length)); } return m; });
  const mine = prof.get(id); if (!mine) return [];
  const out: any[] = [];
  for (const [pid, v] of prof) {
    const q = players.get(pid)!; if (pid === id || q.team === opp || posGroup(q) !== posGroup(me)) continue;
    const dist = Math.sqrt(v.reduce((a, x, i) => a + ((x - mine[i]) / Math.max(1.5, Math.abs(mine[i]) * 0.5 + 1)) ** 2, 0) / v.length);
    if (dist > 1.1) continue;
    for (const x of byPlayer.get(pid)!) if (x.opp === opp && x.g.season === s && played(x)) { const lm = lines.get(`${x.g.id}|${pid}`), c: any = {}; if (lm) for (const m of Object.keys(lm)) c[m] = closing(x.g.id, pid, m)!.line; out.push({ ...cardP(pid), tm: x.team, sim: Math.round(100 * Math.exp(-dist * 0.6)), t: x.g.start, g: x.g.id, s: { ...x.s, z: undefined, t: undefined, pz: undefined, px: undefined, rx: undefined, gx: undefined, rz: undefined, rg: undefined }, c }); }
  }
  return out.sort((a, b) => b.sim - a.sim || b.t - a.t).slice(0, 14);
}
export function playerShots(id: string, sn: number) {
  const out: number[][] = [];
  const box = new Map((byPlayer.get(id) ?? []).map((x) => [x.g.id, x.s.fga as number | undefined])), far = (x: number[]) => Math.hypot(x[0] - 25, x[1]);
  for (const r of db.prepare('SELECT s.game,s.d,g.season,g.start,g.home,g.away FROM shots s JOIN games g ON g.id=s.game WHERE s.player=? AND g.season=? ORDER BY g.start').all(id, sn) as any[]) {
    const all = JSON.parse(r.d) as number[][], over = sn >= HEAVE ? all.length - (box.get(r.game) ?? all.length) : 0, heaves = new Set(over > 0 ? all.filter((x) => !x[2] && far(x) >= 34).sort((a, b) => far(b) - far(a)).slice(0, over) : []);
    for (const x of all) if (!heaves.has(x)) out.push([...x, Math.round(r.start / 1000)]);
  }
  return out;
}
/** Every assist with a recorded spot: x, y, points, period, shot type, scorer, game time. */
export function playerAssists(id: string, sn: number) {
  const d: number[][] = [], who: Record<string, string> = {}, read = (byPlayer.get(id) ?? []).filter((x) => x.g.season === sn && x.g.stype !== 1 && played(x));
  for (const r of db.prepare('SELECT a.d,g.start FROM asts a JOIN games g ON g.id=a.game WHERE a.player=? AND g.season=? ORDER BY g.start').all(id, sn) as any[]) for (const x of JSON.parse(r.d)) { d.push([...x, Math.round(r.start / 1000)]); who[x[5]] ??= cardP(`NBA:${x[5]}`).name; }
  return { d, who, days: read.filter((x) => x.s.az).map((x) => Math.round(x.g.start / 1000)), games: read.length, ast: read.reduce((q, x) => q + (x.s.az ? x.s.ast ?? 0 : 0), 0) };
}

/* ---------- leaders ---------- */
export const leaders = (l: League, s: number) => cached(`ld:${l}:${s}`, () => {
  const K = marketsFor(l).filter((m) => !['pr', 'pa', 'ra', 'sb', 'passRush', 'rushRec'].includes(m.key)).map((m) => m.key), out: any[] = [];
  for (const [pid, a] of byPlayer) {
    const p = players.get(pid); if (p?.league !== l) continue;
    const c = a.filter((x) => x.g.season === s && x.g.stype === 2 && played(x)); if (!c.length) continue;
    const L10 = c.slice(-(l === 'NBA' ? 10 : 4)), mean = (b: PG[], k: string) => { let t = 0, n = 0; for (const x of b) { const v = statValue(l, x.s, k); if (v != null) { t += v; n++; } } return n ? r1(t / n) : null; };
    const sm = (k: string) => c.reduce((q, x) => q + (x.s[k] ?? 0), 0), ex = l === 'NBA' ? { fgp: sm('fga') ? r1((100 * sm('fgm')) / sm('fga')) : null, tpp: sm('tpa') ? r1((100 * sm('tpm')) / sm('tpa')) : null, ftp: sm('fta') ? r1((100 * sm('ftm')) / sm('fta')) : null, ts: sm('fga') ? r1((50 * sm('pts')) / (sm('fga') + 0.44 * sm('fta'))) : null } : { ypc: sm('rushAtt') ? r1(sm('rushYds') / sm('rushAtt')) : null, ypr: sm('rec') ? r1(sm('recYds') / sm('rec')) : null, cmpp: sm('passAtt') ? r1((100 * sm('cmp')) / sm('passAtt')) : null, tshare: r1(sm('tshare') / c.length), snapPct: r1(sm('snapPct') / c.length) };
    out.push({ id: pid, name: p.name, pos: p.pos, team: c.at(-1)!.team, img: p.img, gp: c.length, v: { ...Object.fromEntries(K.map((k) => [k, mean(c, k)])), ...ex }, r: Object.fromEntries(K.map((k) => [k, mean(L10, k)])) });
  }
  return out;
});

/* ---------- line movement ---------- */
export const movers = (l: League) => cached(`mv:${l}`, () => {
  const out: any[] = [];
  for (const [k, mk] of lines) {
    const i = k.indexOf('|'), g = games.get(k.slice(0, i)); if (!g || g.league !== l || g.state !== 'pre' || g.start < Date.now()) continue;
    const pid = k.slice(i + 1), p = players.get(pid); if (!p?.roster) continue;
    for (const [m, ls] of Object.entries(mk)) for (const x of ls) {
      if (x.l0 == null) continue;
      const a = noVig(x.o0, x.u0)?.over, b = noVig(x.o, x.u)?.over, dl = x.line - x.l0, dp = a != null && b != null ? b - a : null;
      if (Math.abs(dl) < 0.5 && Math.abs(dp ?? 0) < 0.025) continue;
      out.push({ p: cardP(pid), g: g.id, m, b: x.book, l0: x.l0, l: x.line, o0: x.o0, o: x.o, u0: x.u0, u: x.u, dl, dp: dp == null ? null : r3(dp), score: Math.abs(dl) / Math.max(1.5, Math.sqrt(x.l0) * 1.2) + Math.abs(dp ?? 0) * 4 });
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 150);
});

/* ---------- do popular angles work? ---------- */
export const angles = (l: League) => cached(`an:${l}`, () => {
  const T: Record<string, { name: string; why: string; n: number; w: number; u: number; pr: number }> = {};
  const add = (k: string, name: string, why: string, side: 'over' | 'under', p: any) => { const a = (T[k] ??= { name, why, n: 0, w: 0, u: 0, pr: 0 }), y = p.y > p.line ? 'over' : 'under', won = y === side, d = toDecimal(side === 'over' ? p.o : p.u); a.n++; if (won) a.w++; if (d) { a.pr++; a.u += won ? d - 1 : -1; } };
  for (const p of trained(l).picks) {
    if (p.y === p.line) continue;
    const a = byPlayer.get(p.pid)!, prior: PG[] = []; for (const x of a) { if (x.g.start >= p.start) break; if (played(x)) prior.push(x); }
    const h10 = hits(l, prior.slice(-10), p.mk, p.line), h5 = hits(l, prior.slice(-5), p.mk, p.line), x = a.find((q) => q.g.id === p.gid)!, vs = prior.filter((q) => q.opp === x.opp).slice(-4), hv = hits(l, vs, p.mk, p.line), ln = closing(p.gid, p.pid, p.mk);
    add('allo', 'Every over', 'The baseline: bet every over', 'over', p); add('allu', 'Every under', 'The baseline: bet every under', 'under', p);
    if (h10 && h10.n === 10) { if (h10.o >= 8) add('h10o', 'Over, hit in 8+ of last 10', 'The most common "hot trend" filter', 'over', p); if (h10.u >= 8) add('h10u', 'Under, hit in 8+ of last 10', 'The same filter on unders', 'under', p); }
    if (h5 && h5.n === 5) { if (h5.o === 5) add('h5o', 'Over, 5 for 5', 'Perfect last five', 'over', p); if (h5.u === 5) add('h5u', 'Under, 5 for 5', 'Perfect last five', 'under', p); }
    if (hv && hv.n >= 3) { if (hv.o === hv.n) add('hvo', 'Over, always beat this opponent', 'Cleared in every one of the last 3 or 4 meetings', 'over', p); if (hv.u === hv.n) add('hvu', 'Under, never beat this opponent', 'Stayed under in every one of the last 3 or 4 meetings', 'under', p); }
    if (ln?.l0 != null && ln.line !== ln.l0) add(ln.line > ln.l0 ? 'mvo' : 'mvu', ln.line > ln.l0 ? 'Over after the line rose' : 'Under after the line fell', 'Following the move at the closing number', ln.line > ln.l0 ? 'over' : 'under', p);
    if (l === 'NBA') { const pv = prior.at(-1); if (pv && p.start - pv.g.start < 1.3 * DAY) add('b2b', 'Under on a back-to-back', 'Second night in a row', 'under', p); }
    if (p.opp >= 1.05) add('mto', 'Over in a soft matchup', 'The defense gives this position 5%+ more than normal', 'over', p); if (p.opp <= 0.95) add('mtu', 'Under in a tough matchup', 'The defense gives this position 5%+ less than normal', 'under', p);
    if (p.mean > p.line * 1.12) add('po', 'Over, our projection 12%+ above', 'Our raw projection against the line', 'over', p); if (p.mean < p.line * 0.88) add('pu', 'Under, our projection 12%+ below', 'Our raw projection against the line', 'under', p);
  }
  return Object.entries(T).map(([k, a]) => ({ k, name: a.name, why: a.why, n: a.n, win: a.w / a.n, roi: a.pr ? a.u / a.pr : null }));
});
export { teamOf, type StatLine };
