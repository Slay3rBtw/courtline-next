/** Team strength learned game by game, never seeing the result it is predicting. */
import type { League } from '../shared/markets.ts';
import { cached, games, season, type Game } from './store.ts';

const K = { NBA: { k: 0.045, hca: 2.2, mu: 114, carry: 0.6 }, NFL: { k: 0.07, hca: 1.6, mu: 22.5, carry: 0.55 } };
export interface GameCheck { n: number; ours: number; market: number; oursTotal: number; marketTotal: number; ats: [number, number] }
const build = (l: League) => cached(`gm:${l}`, () => {
  const c = K[l], off = new Map<string, number>(), def = new Map<string, number>(), chk = { n: 0, ours: 0, market: 0, oursTotal: 0, marketTotal: 0, ats: [0, 0] as [number, number] };
  let mu = c.mu, sn = 0; const cur = season(l), hist = new Map<string, [number, number][]>();
  const pred = (h: string, a: string) => ({ home: mu + (off.get(h) ?? 0) - (def.get(a) ?? 0) + c.hca / 2, away: mu + (off.get(a) ?? 0) - (def.get(h) ?? 0) - c.hca / 2 });
  for (const g of [...games.values()].filter((g) => g.league === l && g.state === 'post' && g.hs != null).sort((a, b) => a.start - b.start)) {
    if (g.season !== sn) { sn = g.season; for (const m of [off, def]) for (const [k, v] of m) m.set(k, v * c.carry); }
    const p = pred(g.home, g.away), m = g.hs! - g.as!, t = g.hs! + g.as!, cl = g.odds?.close;
    if (g.season === cur && cl?.spread != null && cl?.total != null) {
      chk.n++; chk.ours += Math.abs(p.home - p.away - m); chk.market += Math.abs(-cl.spread - m); chk.oursTotal += Math.abs(p.home + p.away - t); chk.marketTotal += Math.abs(cl.total - t);
      const lean = p.home - p.away + cl.spread, r = m + cl.spread; if (Math.abs(lean) >= 2 && r) chk.ats[lean > 0 === r > 0 ? 0 : 1]++;
    }
    const eh = g.hs! - p.home, ea = g.as! - p.away, add = (x: Map<string, number>, k: string, v: number) => x.set(k, (x.get(k) ?? 0) + v);
    add(off, g.home, c.k * eh); add(def, g.away, -c.k * eh); add(off, g.away, c.k * ea); add(def, g.home, -c.k * ea); mu += 0.004 * (eh + ea);
    if (g.season === cur) for (const t of [g.home, g.away]) (hist.get(t) ?? hist.set(t, []).get(t)!).push([g.start, (off.get(t) ?? 0) + (def.get(t) ?? 0)]);
  }
  for (const k of ['ours', 'market', 'oursTotal', 'marketTotal'] as const) chk[k] = chk.n ? Math.round((chk[k] / chk.n) * 10) / 10 : 0;
  return { pred, chk: chk as GameCheck, off, def, hist };
});
export const ratings = build;
export function projectGame(g: Game) { const p = build(g.league).pred(g.home, g.away), r = (x: number) => Math.round(x * 10) / 10; return { home: r(p.home), away: r(p.away), spread: r(p.away - p.home), total: r(p.home + p.away), check: build(g.league).chk }; }
export const gameCheck = (l: League) => build(l).chk;
