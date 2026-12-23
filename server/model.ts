/**
 * Projection model. One chronological pass over real games; a projection for a game only ever
 * sees games that finished before it, so the backtest and today's numbers use identical code.
 */
import { NBA_MARKETS, NFL_MARKETS, statValue, type League } from '../shared/markets.ts';
import { ev, noVig, toDecimal } from '../shared/odds.ts';
import { byGame, cached, closing, games, players, played, posGroup, season, type Game, type PG } from './store.ts';

const lg = (() => { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; return (x: number) => { let y = x; const t = x + 5.5 - (x + 0.5) * Math.log(x + 5.5); let s = 1.000000000190015; for (const k of c) s += k / ++y; return -t + Math.log((2.5066282746310005 * s) / x); }; })();
/** P(X > line) and P(X < line) for a negative binomial with this mean and variance. */
export function countProb(mean: number, variance: number, line: number): { over: number; under: number } {
  const m = Math.max(mean, 0.02), v = Math.max(variance, m * 1.02), r = (m * m) / (v - m), p = r / (r + m);
  let below = 0, at = 0;
  for (let k = 0; k <= Math.floor(line); k++) {
    const pr = Math.exp(lg(k + r) - lg(r) - lg(k + 1) + r * Math.log(p) + k * Math.log(1 - p));
    if (k < line) below += pr; else if (k === line) at = pr;
  }
  const under = Math.min(1, below);
  return { over: Math.max(0, 1 - under - at), under };
}
export function normalProb(mean: number, variance: number, line: number): { over: number; under: number } {
  const z = (line - mean) / Math.sqrt(Math.max(variance, 1)), t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail = 0.3989423 * Math.exp((-z * z) / 2) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const over = z > 0 ? tail : 1 - tail;
  return { over, under: 1 - over };
}
const YARDS = new Set(['passYds', 'rushYds', 'recYds', 'rushRec', 'passRush', 'longRec', 'longRush', 'longCmp']);
export const winProb = (mk: string, mean: number, v: number, line: number) => (YARDS.has(mk) ? normalProb : countProb)(mean, v, line);

/** Markets we project: the ones books actually price for the full game. */
export const MODELED: Record<League, string[]> = {
  NBA: NBA_MARKETS.filter((m) => m.core).map((m) => m.key), NFL: NFL_MARKETS.filter((m) => m.core).map((m) => m.key),
};
export interface Projection { mean: number; variance: number; min: number | null; base: number; opp: number; n: number }
interface Hist { n: number; min: number; minW: number; f: Record<string, { v: number; w: number; e2: number; e2w: number; ex: number }>; last: number; season: number }

export class Model {
  h = new Map<string, Hist>();
  d = new Map<string, { a: number; e: number }>();
  constructor(public l: League) {}
  project(pid: string, opp: string, mk: string): Projection | null {
    const h = this.h.get(pid), f = h?.f[mk];
    if (!h || !f || h.n < 5) return null;
    const nba = this.l === 'NBA', min = nba ? h.min / h.minW : null, base = (f.v / f.w) * (nba ? min! : 1);
    const c = this.d.get(`${opp}|${posGroup(players.get(pid))}|${mk}`);
    // Defense is pulled toward average until there is enough evidence.
    const prior = nba ? 14 : 5, scale = c ? c.e / Math.max(1e-6, this.unit.get(mk) ?? 1) : 0;
    const raw = c && c.e > 0 ? c.a / c.e : 1, oppF = Math.min(1.25, Math.max(0.8, 1 + (raw - 1) * (scale / (scale + prior))));
    const mean = base * oppF;
    // Spread: how far this player has missed his own projections, blended with a market-wide rate.
    const disp = this.disp.get(mk), typ = disp && disp.m > 0 ? disp.v / disp.m : 1.5;
    const variance = (f.e2 + 10 * typ * mean) / (f.e2w + 10);
    return { mean, variance: Math.max(variance, YARDS.has(mk) ? mean * 2 : mean * 0.9), min, base, opp: oppF, n: h.n };
  }
  unit = new Map<string, number>();
  disp = new Map<string, { v: number; m: number }>();
  update(game: Game) {
    const nba = this.l === 'NBA';
    for (const x of byGame.get(game.id) ?? []) {
      if (!played(x)) continue;
      const h = this.h.get(x.p) ?? this.h.set(x.p, { n: 0, min: 0, minW: 0, f: {}, last: 0, season: game.season }).get(x.p)!;
      // Old seasons fade: a new season keeps less than half the weight of the last one.
      if (h.season !== game.season) { const k = 0.4; h.min *= k; h.minW *= k; for (const f of Object.values(h.f)) { f.v *= k; f.w *= k; f.e2 *= k; f.e2w *= k; } h.season = game.season; }
      const pos = posGroup(players.get(x.p));
      for (const mk of MODELED[this.l]) {
        const y = statValue(this.l, x.s, mk);
        if (y == null) continue;
        const f = (h.f[mk] ??= { v: 0, w: 0, e2: 0, e2w: 0, ex: 0 });
        if (h.n >= 5 && f.w > 0) {
          const rate = f.v / f.w, exp = nba ? rate * x.s.min : rate;
          const c = this.d.get(`${x.opp}|${pos}|${mk}`) ?? this.d.set(`${x.opp}|${pos}|${mk}`, { a: 0, e: 0 }).get(`${x.opp}|${pos}|${mk}`)!;
          const k = nba ? 0.985 : 0.95; c.a = c.a * k + y; c.e = c.e * k + exp;
          const u = this.unit.get(mk) ?? exp; this.unit.set(mk, u * 0.9995 + exp * 0.0005);
          const mean = rate * (nba ? h.min / h.minW : 1), err = (y - mean) ** 2;
          f.e2 = f.e2 * 0.97 + err; f.e2w = f.e2w * 0.97 + 1;
          const D = this.disp.get(mk) ?? this.disp.set(mk, { v: 0, m: 0 }).get(mk)!; D.v += err; D.m += mean;
        }
        // Per-minute rate moves slowly; yardage in the NFL moves a little faster.
        const k = nba ? 0.965 : 0.9;
        f.v = f.v * k + y; f.w = f.w * k + (nba ? x.s.min : 1);
      }
      const km = 0.86; h.min = h.min * km + (x.s.min ?? 0); h.minW = h.minW * km + 1; h.n++; h.last = game.start;
    }
  }
}

export interface Pick { gid: string; start: number; pid: string; mk: string; line: number; o: number | null; u: number | null; model: number; mkt: number | null; final: number; mean: number; opp: number; y: number; side: 'over' | 'under'; edge: number | null; won: boolean | null }
export interface Calib { a: number; b: number; c: number }
const logit = (p: number) => { const q = Math.min(0.985, Math.max(0.015, p)); return Math.log(q / (1 - q)); };
const sig = (x: number) => 1 / (1 + Math.exp(-x));
/** Mixes the model with the market. Weights are learned only from earlier games. */
export const blend = (c: Calib, model: number, mkt: number | null) => sig(c.a + c.b * logit(model) + c.c * logit(mkt ?? 0.5));
function fit(rows: { m: number; k: number; y: number }[]): Calib {
  let w = [0, 0.3, 0.7];
  for (let it = 0; it < 25; it++) {
    const H = [[1, 0, 0], [0, 8, 0], [0, 0, 8]], g = [w[0], 8 * (w[1] - 0.2), 8 * (w[2] - 0.8)];
    for (const r of rows) { const x = [1, r.m, r.k], p = sig(w[0] + w[1] * r.m + w[2] * r.k), v = p * (1 - p); for (let i = 0; i < 3; i++) { g[i] += (p - r.y) * x[i]; for (let j = 0; j < 3; j++) H[i][j] += v * x[i] * x[j]; } }
    const A = H.map((r, i) => [...r, g[i]]);
    for (let i = 0; i < 3; i++) { for (let j = i + 1; j < 3; j++) { const f = A[j][i] / A[i][i]; for (let k = i; k < 4; k++) A[j][k] -= f * A[i][k]; } }
    const s = [0, 0, 0]; for (let i = 2; i >= 0; i--) { s[i] = A[i][3]; for (let j = i + 1; j < 3; j++) s[i] -= A[i][j] * s[j]; s[i] /= A[i][i]; }
    w = w.map((x, i) => x - s[i]); if (Math.max(...s.map(Math.abs)) < 1e-6) break;
  }
  return { a: w[0], b: w[1], c: w[2] };
}

export interface Trained { model: Model; calib: Calib; picks: Pick[]; trainedOn: number }
/** Runs every finished game in order, then hands back a model ready for tonight. */
export const trained = (l: League): Trained => cached(`model:${l}`, () => {
  const M = new Model(l), list = [...games.values()].filter((g) => g.league === l && g.state === 'post' && g.stats === 2).sort((a, b) => a.start - b.start);
  const cur = season(l), picks: Pick[] = [], tr: { m: number; k: number; y: number }[] = [];
  let calib: Calib = { a: 0, b: 0.2, c: 0.8 }, lastFit = 0, i = 0;
  while (i < list.length) {
    // Games that start the same day are projected together, before any of them is learned from.
    let j = i; while (j < list.length && list[j].start - list[i].start < 12 * 3600e3) j++;
    if (tr.length > 1500 && tr.length - lastFit > 400) { calib = fit(tr); lastFit = tr.length; }
    const pend: typeof tr = [];
    for (const g of list.slice(i, j)) for (const x of byGame.get(g.id) ?? []) {
      if (!played(x)) continue;
      for (const mk of MODELED[l]) {
        const c = closing(g.id, x.p, mk); if (!c) continue;
        const y = statValue(l, x.s, mk), pr = y == null ? null : M.project(x.p, x.opp, mk);
        if (y == null || !pr) continue;
        const w = winProb(mk, pr.mean, pr.variance, c.line), model = w.over / Math.max(1e-6, w.over + w.under), nv = noVig(c.o, c.u);
        // One-sided prices (anytime touchdown) carry no removable margin, so they are not graded here.
        if (c.o != null && c.u == null) continue;
        const final = blend(calib, model, nv?.over ?? null), side = final >= (nv?.over ?? 0.5) ? 'over' : 'under';
        const price = side === 'over' ? c.o : c.u, ps = side === 'over' ? final : 1 - final;
        if (y !== c.line) pend.push({ m: logit(model), k: logit(nv?.over ?? 0.5), y: y > c.line ? 1 : 0 });
        if (g.season === cur && lastFit) picks.push({ gid: g.id, start: g.start, pid: x.p, mk, line: c.line, o: c.o, u: c.u, model, mkt: nv?.over ?? null, final, mean: pr.mean, opp: pr.opp, y, side, edge: ev(ps, price), won: y === c.line ? null : (y > c.line) === (side === 'over') });
      }
    }
    tr.push(...pend);
    for (const g of list.slice(i, j)) M.update(g);
    i = j;
  }
  if (tr.length > 300) calib = fit(tr);
  return { model: M, calib, picks, trainedOn: tr.length };
});

export const backtest = (l: League) => cached(`bt:${l}`, () => {
  const { picks, calib, trainedOn } = trained(l), graded = picks.filter((p) => p.won != null);
  const sum = (a: Pick[]) => {
    let w = 0, units = 0, priced = 0;
    for (const p of a) { if (p.won) w++; const pr = p.side === 'over' ? p.o : p.u, d = toDecimal(pr); if (d) { priced++; units += p.won ? d - 1 : -1; } }
    return { n: a.length, win: a.length ? w / a.length : null, units: priced ? units : null, roi: priced ? units / priced : null, priced };
  };
  const brier = (f: (p: Pick) => number | null) => { let s = 0, n = 0; for (const p of graded) { const q = f(p); if (q == null) continue; s += (q - (p.y > p.line ? 1 : 0)) ** 2; n++; } return n ? s / n : null; };
  const cuts = l === 'NBA' ? [-1, -0.06, -0.04, -0.02, 0, 0.02, 9] : [];
  const buckets = l === 'NBA' ? cuts.slice(0, -1).map((lo, i) => ({ lo, hi: cuts[i + 1], ...sum(graded.filter((p) => p.edge != null && p.edge >= lo && p.edge < cuts[i + 1])) }))
    : [0.5, 0.52, 0.54, 0.56, 0.6].map((lo, i, a) => ({ lo, hi: a[i + 1] ?? 1, ...sum(graded.filter((p) => { const q = Math.max(p.final, 1 - p.final); return q >= lo && q < (a[i + 1] ?? 1); })) }));
  const rel = Array.from({ length: 10 }, (_, i) => { const a = graded.filter((p) => p.final >= i / 10 && p.final < (i + 1) / 10); return { p: a.length ? a.reduce((s, x) => s + x.final, 0) / a.length : null, hit: a.length ? a.filter((x) => x.y > x.line).length / a.length : null, n: a.length }; });
  const markets = MODELED[l].map((mk) => { const a = graded.filter((p) => p.mk === mk); return { mk, ...sum(a), mae: a.length ? a.reduce((s, p) => s + Math.abs(p.mean - p.y), 0) / a.length : null, lineMae: a.length ? a.reduce((s, p) => s + Math.abs(p.line - p.y), 0) / a.length : null }; }).filter((x) => x.n);
  return { all: sum(graded), positive: sum(graded.filter((p) => (p.edge ?? -1) > 0)), brierModel: brier((p) => p.model), brierFinal: brier((p) => p.final), brierMarket: brier((p) => p.mkt ?? 0.5), always: { over: graded.filter((p) => p.y > p.line).length / Math.max(1, graded.length) }, buckets, rel, markets, calib, trainedOn, from: graded[0]?.start ?? null, to: graded.at(-1)?.start ?? null };
});
export type { PG };
