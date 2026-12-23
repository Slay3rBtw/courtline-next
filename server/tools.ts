/** The analysis tools: a tester for the reader's own rules, alternate lines, role changes, and who gains when a regular is out. */
import { statValue, type League } from '../shared/markets.ts';
import { implied, toDecimal } from '../shared/odds.ts';
import type { Rung } from '../shared/quote.ts';
import { cardP, hits, outNow, restMap, usage } from './analytics.ts';
import { db } from './db.ts';
import { trained } from './model.ts';
import { byGame, byPlayer, cached, closing, games, leagueGames, played, players, season, upcomingGames, type PG } from './store.ts';

const r1 = (x: number) => Math.round(x * 10) / 10, avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

/* ---------- strategy tester ---------- */
/** What was known before each game, for every prop that closed this season. Rates are for the over, in percent. */
export interface Row { t: number; mk: string; line: number; y: number; o: number | null; u: number | null; f: Record<string, number | null> }
export const rows = (l: League) => cached(`tst:${l}`, () => {
  const out: Row[] = [], rm = restMap(l), s = season(l), prior = new Map<string, PG[]>();
  for (const p of trained(l).picks) {
    const k = `${p.pid}|${p.gid}`; let a = prior.get(k);
    if (!a) { a = []; for (const x of byPlayer.get(p.pid) ?? []) { if (x.g.start >= p.start) break; if (played(x)) a.push(x); } prior.set(k, a); }
    const now = byPlayer.get(p.pid)!.find((x) => x.g.id === p.gid)!, g = now.g, sp = g.odds?.close?.spread, tot = g.odds?.close?.total ?? null, mine = sp == null ? null : now.home ? sp : -sp || 0, R = (q: PG[], min: number) => { const h = hits(l, q, p.mk, p.line); return h && h.n >= min ? (100 * h.o) / h.n : null; }, cur = a.filter((x) => x.g.season === s), v = cur.map((x) => statValue(l, x.s, p.mk)).filter((x) => x != null) as number[], c = closing(p.gid, p.pid, p.mk);
    let st = 0; for (let i = a.length - 1; i >= 0; i--) { const x = statValue(l, a[i].s, p.mk); if (x == null) continue; const d = x > p.line ? 1 : x < p.line ? -1 : 0; if (!d || (st && Math.sign(st) !== d)) break; st += d; }
    const m = avg(v), last = a.slice(-10).map((x) => (l === 'NBA' ? x.s.min : x.s.snapPct)).filter((x) => x != null) as number[];
    out.push({ t: p.start, mk: p.mk, line: p.line, y: p.y, o: p.o, u: p.u, f: { l5: R(a.slice(-5), 5), l10: R(a.slice(-10), 10), l20: R(a.slice(-20), 15), h2h: R(a.filter((x) => x.opp === now.opp).slice(-6), 2), st, avg: m == null || v.length < 5 ? null : (100 * (m - p.line)) / Math.max(1, p.line), proj: (100 * (p.mean - p.line)) / Math.max(1, p.line), dvp: 100 * (p.opp - 1), mv: c?.l0 == null ? null : c.line - c.l0, min: avg(last), loc: now.home ? 1 : 0, spr: mine, tot, rest: rm.get(`${p.gid}|${now.team}`) ?? null } });
  }
  return out;
});
/** Filters whose sign or scale turns around when the bet is an under. */
const FLIP: Record<string, (x: number) => number> = Object.fromEntries([...['l5', 'l10', 'l20', 'h2h'].map((k) => [k, (x: number) => 100 - x]), ...['st', 'avg', 'proj', 'dvp', 'mv'].map((k) => [k, (x: number) => -x || 0])]);
export function runTest(all: Row[], side: 'over' | 'under', rules: Record<string, [number | null, number | null]>, mks: string[]) {
  const R = Object.entries(rules), want = new Set(mks), day = new Map<string, [number, number]>(), M = new Map<string, [number, number, number, number]>(), T = [0, 0, 0, 0], half: number[][] = [[0, 0], [0, 0]], mid = all.length ? all[Math.floor(all.length / 2)].t : 0, ret: number[] = [];
  let n = 0, w = 0, push = 0, be = 0;
  for (const x of all) {
    if (want.size && !want.has(x.mk)) continue;
    const pr = side === 'over' ? x.o : x.u;
    if (!R.every(([k, [a, b]]) => { let v = k === 'line' ? x.line : k === 'pr' ? toDecimal(pr) : x.f[k]; if (v == null) return false; if (side === 'under' && FLIP[k]) v = FLIP[k](v); return (a == null || v >= a - 1e-9) && (b == null || v <= b + 1e-9); })) continue;
    if (x.y === x.line) { push++; continue; }
    const won = x.y > x.line === (side === 'over'), d = toDecimal(pr); n++; if (won) w++;
    const e = M.get(x.mk) ?? [0, 0, 0, 0]; e[0]++; if (won) e[1]++;
    if (d) { const u = won ? d - 1 : -1; T[0]++; T[1] += u; be += implied(pr)!; ret.push(u); e[2]++; e[3] += u; const h = half[x.t < mid ? 0 : 1]; h[0]++; h[1] += u; const k = new Date(x.t - 5 * 3600e3).toISOString().slice(0, 10), q = day.get(k) ?? [0, 0]; q[0]++; q[1] += u; day.set(k, q); }
    M.set(x.mk, e);
  }
  let run = 0, top = 0, dd = 0; const curve = [...day].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, [c, u]]) => { run += u; top = Math.max(top, run); dd = Math.max(dd, top - run); return [k, r1(run), c]; });
  const roi = T[0] ? T[1] / T[0] : null, sd = ret.length > 1 ? Math.sqrt(ret.reduce((a, x) => a + (x - roi!) ** 2, 0) / (ret.length - 1)) : 0;
  return { n, w, push, priced: T[0], units: r1(T[1]), roi, need: T[0] ? be / T[0] : null, luck: ret.length > 1 ? (1.96 * sd) / Math.sqrt(ret.length) : null, dd: r1(dd), halves: half.map(([c, u]) => ({ n: c, roi: c ? u / c : null })), curve, markets: [...M].map(([mk, [c, q, p, u]]) => ({ mk, n: c, win: q / c, roi: p ? u / p : null })).sort((a, b) => b.n - a.n), total: all.length };
}
/** Up to 700 sample values per filter, so the sliders can show where props usually sit. */
export const meta = (l: League) => cached(`tsm:${l}`, () => { const a = rows(l), step = Math.max(1, Math.floor(a.length / 700)), s = a.filter((_, i) => i % step === 0), v: Record<string, number[]> = { line: s.map((x) => x.line), pr: s.map((x) => toDecimal(x.o)).filter((x) => x != null) as number[] }; for (const k of Object.keys(a[0]?.f ?? {})) v[k] = s.map((x) => x.f[k]).filter((x) => x != null).map((x) => r1(x!)); return { v, n: a.length, from: a[0]?.t ?? null, to: a.at(-1)?.t ?? null, markets: [...new Set(a.map((x) => x.mk))], priced: a.some((x) => x.o != null && x.u != null) }; });

/* ---------- alternate lines ---------- */
const altRows = (l: League) => cached(`board:alt:${l}`, () => {
  const out: { g: string; p: string; m: string; line: number; b: [string, number][] }[] = [], ok = new Map(upcomingGames(l).map((g) => [g.id, g]));
  for (const r of db.prepare('SELECT game,player,book,j FROM alts').all() as any[]) {
    const g = ok.get(r.game), p = players.get(r.player); if (!g || !p?.roster || (p.team !== g.home && p.team !== g.away)) continue;
    for (const [m, a] of Object.entries<Rung[]>(JSON.parse(r.j))) for (const [line, price] of a) if (price != null) out.push({ g: r.game, p: r.player, m, line, b: [[r.book, price]] });
  }
  const M = new Map<string, (typeof out)[number]>(); for (const x of out) { const k = `${x.g}|${x.p}|${x.m}|${x.line}`, y = M.get(k); if (y) y.b.push(...x.b); else M.set(k, x); }
  return [...M.values()];
});
export const alts = (l: League, m: string) => cached(`board:alt:${l}:${m}`, () => {
  const all = altRows(l), s = season(l), a = all.filter((x) => x.m === m).map((x) => { const pg = (byPlayer.get(x.p) ?? []).filter(played), h = (q: PG[]) => { const y = hits(l, q, m, x.line); return y ? [y.o, y.n] : null; }, g = games.get(x.g)!, p = players.get(x.p)!, opp = p.team === g.home ? g.away : g.home; return { g: x.g, p: x.p, line: x.line, b: x.b.sort((q, w) => toDecimal(w[1])! - toDecimal(q[1])!), l10: h(pg.slice(-10)), l20: h(pg.slice(-20)), sz: h(pg.filter((y) => y.g.season === s)), h2h: h(pg.filter((y) => y.opp === opp).slice(-8)), opp, home: p.team === g.home, start: g.start }; });
  return { markets: [...new Set(all.map((x) => x.m))], rows: a, players: Object.fromEntries([...new Set(a.map((x) => x.p))].map((id) => [id, cardP(id)])) };
});

/* ---------- role changes ---------- */
const ROLE: Record<League, string[]> = { NBA: ['min', 'fga', 'tpa', 'fta', 'reb', 'ast', 'pts'], NFL: ['snapPct', 'tgts', 'tshare', 'rushAtt', 'rzt', 'recYds', 'rushYds'] };
/** The last few games against the rest of the season, for everyone with a regular role. */
export const roles = (l: League, n: number) => cached(`rol:${l}:${n}`, () => {
  const s = season(l), K = ROLE[l], out: any[] = [], next = new Map<string, { g: string; opp: string; home: boolean; start: number }>(upcomingGames(l).flatMap((g) => [[g.home, { g: g.id, opp: g.away, home: true, start: g.start }], [g.away, { g: g.id, opp: g.home, home: false, start: g.start }]] as [string, { g: string; opp: string; home: boolean; start: number }][]));
  for (const p of players.values()) {
    if (p.league !== l || !p.roster) continue;
    const a = (byPlayer.get(p.id) ?? []).filter((x) => x.g.season === s && played(x)), now = a.slice(-n), was = a.slice(0, -n); if (was.length < (l === 'NBA' ? 6 : 3) || now.length < n) continue;
    const m = (q: PG[], k: string) => avg(q.map((x) => x.s[k]).filter((x) => x != null) as number[]), v = Object.fromEntries(K.map((k) => { const x = m(was, k), y = m(now, k); return [k, x == null || y == null ? null : [r1(x), r1(y)]]; }));
    const main = v[K[0]]; if (!main || Math.max(...main) < (l === 'NBA' ? 14 : 25)) continue;
    out.push({ ...cardP(p.id), gp: a.length, v, s: a.slice(-12).map((x) => x.s[K[0]] ?? null), s2: a.slice(-12).map((x) => x.s[l === 'NBA' ? 'fga' : p.pos === 'RB' ? 'rushAtt' : 'tgts'] ?? null), next: next.get(p.team) ?? null, out: outNow(l, p.team).filter((x) => x !== p.id).map((x) => cardP(x).name) });
  }
  return { keys: K, rows: out };
});

/* ---------- injury boost ---------- */
/** For each regular who is out now: what teammates did this season and last in games that player missed, against games they shared. */
export const boost = (l: League) => cached(`rol:boost:${l}`, () => {
  const s = season(l), K = l === 'NBA' ? ['min', 'pts', 'reb', 'ast', 'fga', 'tpm'] : ['snapPct', 'tgts', 'rec', 'recYds', 'rushAtt', 'rushYds'], out: any[] = [];
  for (const g of upcomingGames(l)) for (const t of [g.away, g.home]) for (const id of outNow(l, t)) {
    const tg = [...leagueGames(l, s - 1), ...leagueGames(l, s)].filter((x) => x.state === 'post' && x.stats === 2 && x.stype !== 1 && (x.home === t || x.away === t)), own = new Set((byPlayer.get(id) ?? []).filter((x) => x.team === t && played(x)).map((x) => x.g.id)), first = tg.findIndex((x) => own.has(x.id)); if (first < 0) continue;
    // Games before the player joined this team say nothing about missing them.
    const span = tg.slice(first), off = span.filter((x) => !own.has(x.id)), mates: any[] = [];
    for (const u of (usage(l, t) as any[]).filter((x) => x.id !== id && !outNow(l, t).includes(x.id)).slice(0, l === 'NBA' ? 9 : 12)) {
      const f = (list: typeof span) => list.map((x) => byGame.get(x.id)?.find((y) => y.p === u.id && y.team === t)).filter((x): x is PG => !!x && played(x)), a = f(span.filter((x) => own.has(x.id))), b = f(off); if (a.length < 3 || b.length < 2) continue;
      const m = (q: PG[], k: string) => avg(q.map((x) => x.s[k] ?? 0))!; mates.push({ ...cardP(u.id), n: [a.length, b.length], v: Object.fromEntries(K.map((k) => [k, [r1(m(a, k)), r1(m(b, k))]])) });
    }
    if (mates.length) { const k = l === 'NBA' ? 'pts' : 'recYds'; out.push({ g: g.id, team: t, opp: t === g.home ? g.away : g.home, home: t === g.home, start: g.start, who: { ...cardP(id), v: usage(l, t).find((x) => x.id === id)?.v }, missed: off.length, mates: mates.sort((x, y) => y.v[k][1] - y.v[k][0] - (x.v[k][1] - x.v[k][0])) }); }
  }
  return { keys: K, rows: out.sort((a, b) => (b.who.v?.[K[0]] ?? 0) - (a.who.v?.[K[0]] ?? 0)) };
});
