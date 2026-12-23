/** What each defense gives up, by position, from finished box scores. */
import { ALLOW, ALLOW_PER, ALLOW_POS, allowKeys, RATE } from '../shared/allow.ts';
import { statValue, supportsPeriods, type League } from '../shared/markets.ts';
import { byGame, cached, closing, leagueGames, played, players, posGroup, season, teams, type Game, type PG } from './store.ts';

/** Below this many games (or starts) a number is shown without a rank. */
const FEW = 3, LAST = { NBA: [10, 5], NFL: [5, 3] };
const CLOSED: Record<League, string[]> = { NBA: ['pts', 'reb', 'ast', 'tpm', 'pra', 'pr', 'pa', 'ra', 'stl', 'blk'], NFL: ['passYds', 'passTd', 'cmp', 'passAtt', 'int', 'rushYds', 'rushAtt', 'recYds', 'rec', 'rushRec', 'atd'] };
type Cell = [avg: number, rank: number | null, n: number] | null;
interface Tot { v: number[]; n: number[] }

const counted = (l: League) => [...ALLOW[l], ...ALLOW_PER[l].flatMap((p) => ALLOW[l].filter((k) => supportsPeriods(l, k)).map((k) => `${p}.${k}`))];
/** The games each team has defended this season, oldest first. */
const defended = (l: League, s: number) => cached(`alg:${l}:${s}`, () => {
  const m = new Map<string, Game[]>();
  for (const g of leagueGames(l, s)) if (g.state === 'post' && g.stats === 2 && g.stype !== 1 && (g.stype === 2 || l === 'NFL')) for (const t of [g.home, g.away]) if (teams.has(`${l}:${t}`)) (m.get(t) ?? m.set(t, []).get(t)!).push(g);
  return m;
});
/** `e` adds up everyone at the position each game. `s` is one starter's average game, for the NBA only: NFL box scores do not mark starters. */
const table = (l: League, s: number) => cached(`allow:${l}:${s}`, () => {
  const K = counted(l), out = allowKeys(l), P = ['ALL', ...ALLOW_POS[l]], G = defended(l, s), W: Record<string, (t: string, a: Game[]) => Game[]> = { all: (_, a) => a, ...Object.fromEntries(LAST[l].map((n) => [`l${n}`, (_: string, a: Game[]) => a.slice(-n)])), home: (t, a) => a.filter((g) => g.home === t), away: (t, a) => a.filter((g) => g.away === t) };
  // One total per team, game, position and reading, so every window below is a plain sum.
  const per = new Map<string, Map<string, Tot>>(), blank = (): Tot => ({ v: new Array(K.length).fill(0), n: new Array(K.length).fill(0) });
  for (const [t, a] of G) for (const g of a) {
    const m = new Map<string, Tot>(), put = (k: string, vals: (number | null)[], start: boolean) => { const o = m.get(k) ?? m.set(k, blank()).get(k)!; vals.forEach((v, i) => { if (v == null) return; o.v[i] += v; o.n[i] = start ? o.n[i] + 1 : 1; }); };
    for (const x of byGame.get(g.id) ?? []) {
      if (x.opp !== t || !played(x)) continue;
      const vals = K.map((k) => statValue(l, x.s, k)), pos = posGroup(players.get(x.p));
      put('ALL|e', vals, false); if (!ALLOW_POS[l].includes(pos)) continue;
      put(`${pos}|e`, vals, false); if (l === 'NBA' && x.s.st) put(`${pos}|s`, vals, true);
    }
    // A game where nobody at the position played, or recorded the stat, still counts as nothing allowed.
    const all = m.get('ALL|e'); if (all) for (const p of ALLOW_POS[l]) { const o = m.get(`${p}|e`) ?? m.set(`${p}|e`, blank()).get(`${p}|e`)!; o.n = all.n.map((n) => n); }
    per.set(`${t}|${g.id}`, m);
  }
  const res: Record<string, { n: Record<string, number>; d: Record<string, Record<string, Cell[]>> }> = {}, lg: Record<string, Record<string, (number | null)[]>> = {}, of: Record<string, Record<string, number[]>> = {};
  for (const [w, pick] of Object.entries(W)) {
    const use = new Map([...G].map(([t, a]) => [t, pick(t, a)]));
    for (const [t, a] of use) (res[t] ??= { n: {}, d: {} }).n[w] = a.length;
    for (const p of P) for (const r of l === 'NBA' && p !== 'ALL' ? ['s', 'e'] : ['e']) {
      const id = `${p}|${r}`, sum = new Map([...use].map(([t, a]) => { const o = blank(); for (const g of a) { const x = per.get(`${t}|${g.id}`)?.get(id); if (x) for (let i = 0; i < K.length; i++) { o.v[i] += x.v[i]; o.n[i] += x.n[i]; } } return [t, o] as const; }));
      const tot = blank(); for (const o of sum.values()) for (let i = 0; i < K.length; i++) { tot.v[i] += o.v[i]; tot.n[i] += o.n[i]; }
      const read = (o: Tot, k: string): [number, number] | null => { const q = RATE[k]; if (!q) { const i = K.indexOf(k); return o.n[i] ? [o.v[i] / o.n[i], o.n[i]] : null; } const [a, b] = q.of.map((x) => K.indexOf(x)); return o.v[b] ? [(o.v[a] / o.v[b]) * (q.pct ? 100 : 1), o.n[b]] : null; };
      (lg[w] ??= {})[id] = out.map((k) => read(tot, k)?.[0] ?? null).map((x) => (x == null ? null : Math.round(x * 100) / 100)); (of[w] ??= {})[id] = [];
      for (const t of sum.keys()) (res[t].d[w] ??= {})[id] = [];
      out.forEach((k, i) => {
        const a = [...sum].map(([t, o]) => ({ t, x: read(o, k) })), R = a.filter((y) => y.x && y.x[1] >= FEW).sort((y, z) => y.x![0] - z.x![0]); of[w][id][i] = R.length;
        for (const { t, x } of a) { const j = x ? R.findIndex((y) => y.x![0] === x[0]) : -1; res[t].d[w][id][i] = x ? [Math.round(x[0] * 100) / 100, x[1] >= FEW && j >= 0 ? j + 1 : null, x[1]] : null; }
      });
    }
  }
  return { res, lg, of };
});
/** One team's page of it: every window, the league beside it, who played them lately, and how overs landed. */
export const allow = (l: League, t: string) => cached(`allowt:${l}:${t}`, () => {
  const s = season(l), T = table(l, s), me = T.res[t]; if (!me) return null;
  const G = defended(l, s).get(t)!, C = CLOSED[l], faced = (g: Game) => (byGame.get(g.id) ?? []).filter((x) => x.opp === t && played(x));
  const overs: Record<string, Record<string, [over: number, under: number, push: number]>> = {};
  for (const g of G) for (const x of faced(g)) { const pos = posGroup(players.get(x.p)); for (const m of C) { const c = closing(g.id, x.p, m), v = c && statValue(l, x.s, m); if (!c || v == null) continue; for (const p of ['ALL', pos]) { const o = ((overs[p] ??= {})[m] ??= [0, 0, 0]); o[v > c.line ? 0 : v < c.line ? 1 : 2]++; } } }
  const busy = (x: PG) => (l === 'NBA' ? x.s.min >= 14 : ALLOW[l].some((k) => (statValue(l, x.s, k) ?? 0) > 0));
  const recent = G.slice(l === 'NBA' ? -10 : -6).reverse().flatMap((g) => faced(g).filter((x) => ALLOW_POS[l].includes(posGroup(players.get(x.p))) && busy(x)).map((x) => ({ g: g.id, t: g.start, h: x.home ? 1 : 0, p: x.p, n: players.get(x.p)!.name, tm: x.team, pos: posGroup(players.get(x.p)), st: x.s.st ? 1 : 0, min: l === 'NBA' ? Math.round(x.s.min) : x.s.snapPct == null ? null : Math.round(x.s.snapPct), s: Object.fromEntries(ALLOW[l].map((k) => [k, statValue(l, x.s, k)]).filter((y) => y[1])), c: Object.fromEntries(C.map((m) => [m, closing(g.id, x.p, m)?.line]).filter((y) => y[1] != null)) })));
  return { team: t, season: s, keys: allowKeys(l), last: LAST[l], n: me.n, d: me.d, lg: T.lg, of: T.of, overs, recent };
});
