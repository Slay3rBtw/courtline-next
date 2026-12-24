/** Player prop prices from four sources. Every row keeps the source it came from. */
import type { League } from '../shared/markets.ts';
import { parseAmerican, toAmerican } from '../shared/odds.ts';
import type { GameLadders } from '../shared/gameline.ts';
import { sane, type Rung } from '../shared/quote.ts';
import { getJson, NotFound, pool } from './http.ts';
import { normName } from './teams.ts';

export interface Quote { player: string; market: string; line: number; o: number | null; u: number | null; l0?: number | null; o0?: number | null; u0?: number | null; ts?: number }
export interface BookResult { quotes: Quote[]; alts: Map<string, Record<string, Rung[]>>; game?: GameLadders }

const T: Record<League, Record<string, string>> = {
  NBA: { 1: 'pts', 2: 'ast', 3: 'reb', 4: 'tpm', 5: 'stl', 6: 'blk', 87: 'pa', 88: 'pr', 89: 'ra', 90: 'pra', 91: 'sb' },
  NFL: { 8: 'passYds', 9: 'cmp', 10: 'passTd', 11: 'rushAtt', 12: 'rushYds', 13: 'recYds', 14: 'rec', 15: 'int', 16: 'passAtt', 17: 'longCmp', 18: 'passRush', 19: 'longRec', 20: 'rushRec', 21: 'longRush', 22: 'kpts', 23: 'xpm', 24: 'fgm',
    186: 'h1.passYds', 187: 'h1.recYds', 189: 'h1.rushYds', 191: 'q1.passYds', 192: 'q1.recYds', 193: 'q1.rushYds' },
};
const YES: Record<League, Record<string, string>> = { NBA: { 92: 'dd', 93: 'td' }, NFL: { 31: 'atd', 66: 'h1.atd', 67: 'q1.atd' } };
const MILE: Record<League, Record<string, string>> = {
  NBA: { 218: 'pts', 219: 'ast', 220: 'reb', 221: 'tpm', 222: 'stl', 223: 'blk', 224: 'q1.ast', 225: 'pra', 226: 'pa', 227: 'pr', 228: 'q1.pts', 229: 'q1.reb', 327: 'ra', 336: 'sb' },
  NFL: { 194: 'passYds', 195: 'recYds', 196: 'rushYds', 197: 'rushRec', 198: 'passTd', 199: 'int', 200: 'passAtt', 201: 'rushAtt', 202: 'rec', 203: 'kpts', 205: 'fgm', 207: 'cmp', 209: 'passRush', 211: 'q1.passYds', 212: 'q1.rushYds', 213: 'q1.recYds', 214: 'h1.passYds', 215: 'h1.rushYds', 216: 'h1.recYds' },
};
const num = (x: unknown) => { const n = Number(x); return x == null || !Number.isFinite(n) ? null : n; };

/**
 * DraftKings lines, carried by ESPN and keyed by athlete id, so no name matching.
 * ESPN BET (provider 58, most of 2025) is deliberately not used: its archived lines miss the real
 * results by far more than any sportsbook closing line should, so they are not trustworthy closes.
 */
export function parseEspnProps(l: League, items: any[]): BookResult {
  const pairs = new Map<string, any[]>();
  const alts: BookResult['alts'] = new Map();
  const quotes: Quote[] = [];
  for (const it of items) {
    const id = /athletes\/(\d+)/.exec(it.athlete?.$ref ?? '')?.[1];
    if (!id) continue;
    const player = `${l}:${id}`, ty = String(it.type?.id), price = parseAmerican(it.odds?.american?.value);
    if (T[l][ty]) { const k = `${player}|${T[l][ty]}`; (pairs.get(k) ?? pairs.set(k, []).get(k)!).push(it); }
    else if (YES[l][ty] && price != null) quotes.push({ player, market: YES[l][ty], line: 0.5, o: price, u: null, l0: 0.5, o0: parseAmerican(it.odds?.american?.open), u0: null, ts: Date.parse(it.lastUpdated) || undefined });
    else if (MILE[l][ty] && price != null) {
      const v = num(it.current?.target?.value);
      if (v == null) continue;
      const a = alts.get(player) ?? alts.set(player, {}).get(player)!;
      (a[MILE[l][ty]] ??= []).push([v - 0.5, price, null]);
    }
  }
  for (const [k, list] of pairs) {
    const [player, market] = k.split('|');
    // The feed lists over then under for the same line.
    const byLine = new Map<number, any[]>();
    for (const it of list) { const v = num(it.current?.target?.value); if (v != null) (byLine.get(v) ?? byLine.set(v, []).get(v)!).push(it); }
    let best: Quote | null = null, bal = Infinity;
    for (const [line, its] of byLine) {
      const two = its.length === 2;
      const p = (i: number, w: 'value' | 'open') => (two ? parseAmerican(its[i].odds?.american?.[w]) : null);
      const cand: Quote = { player, market, line, o: p(0, 'value'), u: p(1, 'value'), l0: num(its[0].open?.target?.value), o0: p(0, 'open'), u0: p(1, 'open'), ts: Date.parse(its[0].lastUpdated) || undefined };
      const b = cand.o != null && cand.u != null ? Math.abs(cand.o < 0 === cand.u < 0 ? cand.o - cand.u : Math.abs(cand.o) + Math.abs(cand.u) - 200) : 1e6;
      if (b < bal || !best) { best = cand; bal = b; }
    }
    if (best) quotes.push(best);
  }
  for (const a of alts.values()) for (const m of Object.keys(a)) a[m] = sane(a[m]);
  return { quotes, alts };
}

const PATH = { NBA: 'basketball/leagues/nba', NFL: 'football/leagues/nfl' };
export async function espnProps(l: League, eid: string): Promise<{ book: string; r: BookResult } | null> {
  for (const [pid, book] of [['100', 'DraftKings']]) {
    try {
      const items: any[] = [];
      for (let page = 1; page < 6; page++) {
        const d = await getJson(`https://sports.core.api.espn.com/v2/sports/${PATH[l]}/events/${eid}/competitions/${eid}/odds/${pid}/propBets?lang=en&region=us&limit=1000&page=${page}`, 'DraftKings (via ESPN)');
        items.push(...(d.items ?? []));
        if (page >= (d.pageCount ?? 1)) break;
      }
      if (items.length) return { book, r: parseEspnProps(l, items) };
    } catch (e) { if (!(e instanceof NotFound)) throw e; }
  }
  return null;
}

/** Words in a book's market title -> our market. Anything not recognised is dropped, never guessed. */
export function marketFromLabel(l: League, raw: string): string | null {
  let s = raw.toLowerCase().replace(/&/g, '+').replace(/ and /g, ' + ').replace(/,/g, ' +').replace(/\s*\+\s*(\+\s*)*/g, ' + ').replace(/\s+/g, ' ').trim();
  let per = '';
  if (/1st quarter|first quarter|quarter 1/.test(s)) per = 'q1.';
  else if (/1st half|first half/.test(s)) per = 'h1.';
  else if (/quarter|half/.test(s)) return null;
  const has = (w: RegExp) => w.test(s);
  let m: string | null = null;
  if (l === 'NBA') {
    // "Made 3 Points Shots" is threes, not points.
    s = s.replace(/\b(3|three)[ -]?(points?|pointers?|pts?)\b( shots?| field goals?)?/g, 'threes');
    const p = has(/point(?!.?er|.?field)|\bpts\b/), r = has(/rebound|\breb/), a = has(/assist|\bast\b/), st = has(/steal/), b = has(/block/), t = has(/three/);
    if (has(/double.?double/)) m = 'dd'; else if (has(/triple.?double/)) m = 'td';
    else if (has(/attempt|free throw|offensive|defensive|turnover|most|first|leader|race|odd|team/)) m = null;
    else if (t) m = p || r || a ? null : 'tpm';
    else if (p && r && a) m = 'pra'; else if (p && r) m = 'pr'; else if (p && a) m = 'pa'; else if (r && a) m = 'ra';
    else if (st && b) m = 'sb'; else if (st) m = 'stl'; else if (b) m = 'blk'; else if (p) m = 'pts'; else if (r) m = 'reb'; else if (a) m = 'ast';
  } else {
    const yd = has(/yard|yds/), td = has(/touchdown|\btds?\b/), pa = has(/pass/), ru = has(/rush/), re = has(/receiv|\brec\b/);
    if (has(/most|first|leader|race|last|defen|tackle|sack|team|either|each|both|to win|matchup/)) m = null;
    else if (has(/longest/)) m = has(/recep|catch/) ? 'longRec' : ru ? 'longRush' : has(/compl|pass/) ? 'longCmp' : null;
    else if (yd) m = pa && ru ? 'passRush' : ru && re ? 'rushRec' : pa ? 'passYds' : ru ? 'rushYds' : re ? 'recYds' : null;
    else if (td) m = pa ? 'passTd' : has(/anytime|to score/) && !has(/2\+|3\+|two|three|2 or|3 or/) ? 'atd' : null;
    else if (has(/intercept/)) m = 'int'; else if (has(/completion/)) m = 'cmp';
    else if (has(/attempt|carries/)) m = pa ? 'passAtt' : 'rushAtt';
    else if (has(/reception/)) m = 'rec'; else if (has(/kicking point/)) m = 'kpts'; else if (has(/field goals? made/)) m = 'fgm'; else if (has(/extra point|pats? made/)) m = 'xpm';
  }
  return m ? per + m : null;
}

type Raw = { name: string; market: string; line: number; side: 'o' | 'u'; price: number; mile: boolean };
/** Groups raw over/under selections into one main line plus alternates. */
export function assemble(raws: Raw[], resolve: (name: string) => string | null, opts?: { allowOneSided?: boolean }): BookResult & { unmatched: string[] } {
  const g = new Map<string, Map<number, { o: number | null; u: number | null; mile: boolean }>>();
  const unmatched = new Set<string>();
  for (const r of raws) {
    const id = resolve(r.name);
    if (!id) { unmatched.add(r.name); continue; }
    const k = `${id}|${r.market}`, m = g.get(k) ?? g.set(k, new Map()).get(k)!;
    const c = m.get(r.line) ?? { o: null, u: null, mile: true };
    if (!r.mile) c.mile = false;
    if (r.side === 'o') { if (c.o == null || !r.mile) c.o = r.price; } else c.u = r.price;
    m.set(r.line, c);
  }
  const quotes: Quote[] = [], alts: BookResult['alts'] = new Map();
  for (const [k, m] of g) {
    const [player, market] = k.split('|');
    const ov = sane([...m].map(([line, c]) => [line, c.o, c.u] as Rung));
    const ok = new Map(ov.map((r) => [r[0], { o: r[1], u: r[2] ?? null }]));
    let best: [number, { o: number | null; u: number | null }] | null = null, bal = Infinity;
    for (const [line, c] of ok) {
      if (c.o == null || c.u == null) continue;
      const po = c.o > 0 ? 100 / (c.o + 100) : -c.o / (100 - c.o), pu = c.u > 0 ? 100 / (c.u + 100) : -c.u / (100 - c.u);
      const b = Math.abs(po - pu);
      if (b < bal) { bal = b; best = [line, c]; }
    }
    if (best) quotes.push({ player, market, line: best[0], o: best[1].o, u: best[1].u });
    else if (['dd', 'td', 'atd'].includes(market) && m.get(0.5)?.o != null) quotes.push({ player, market, line: 0.5, o: m.get(0.5)!.o, u: null });
    else if (opts?.allowOneSided) {
      let one: [number, { o: number | null; u: number | null }] | null = null, dist = Infinity;
      for (const [line, c] of ok) {
        if (c.o == null) continue;
        const po = c.o > 0 ? 100 / (c.o + 100) : -c.o / (100 - c.o);
        if (po < 0.2 || po > 0.8) continue;
        const d = Math.abs(po - 0.5);
        if (d < dist) { dist = d; one = [line, c]; }
      }
      if (one) quotes.push({ player, market, line: one[0], o: one[1].o, u: null });
    }
    if (ov.length > 1) { const a = alts.get(player) ?? alts.set(player, {}).get(player)!; a[market] = ov; }
  }
  return { quotes, alts, unmatched: [...unmatched] };
}

/** "2+ Receptions By The Player - First Half" is a first-half market, so what follows the dash has to be read before it is cut. */
export function kambiMarket(l: League, label: string): string | null {
  const m = /^(.*?)\s+-\s+([^-]*)$/.exec(label), per = (m?.[2] ?? '').replace(/including overtime|inc\.? ot/i, '').trim();
  return marketFromLabel(l, `${(m?.[1] ?? label).replace(/by the player.*|scored by.*/i, '').replace(/^\d+\+ /, '')} ${per}`);
}

/** Collects the two sides of each full-game line, whatever order the feed sends them in. */
function ladders() {
  const m = new Map<keyof GameLadders, Map<number, Rung>>();
  return {
    put(k: keyof GameLadders, line: number, side: 1 | 2, price: number) { const a = m.get(k) ?? m.set(k, new Map()).get(k)!, r = a.get(line) ?? a.set(line, [line, null, null]).get(line)!; r[side] ??= price; },
    out(): GameLadders { return Object.fromEntries([...m].map(([k, a]) => [k, sane([...a.values()])]).filter(([, a]) => a.length)); },
  };
}
const named = (x: unknown, nick: string) => String(x ?? '').toLowerCase().endsWith(nick.toLowerCase());
/** Full-game spreads, totals and team totals. Halves, quarters and side bets carry other words in the label, so only exact labels count. */
export function kambiGame(offers: any[], home: string, away: string): GameLadders {
  const L = ladders();
  for (const b of offers) {
    const label = String(b.criterion?.englishLabel ?? '').replace(/ - Including Overtime$/i, ''), team = /^Total Points by (.+)$/i.exec(label)?.[1];
    const k: keyof GameLadders | null = label === 'Point Spread' ? 'margin' : label === 'Total Points' ? 'total' : team && named(team, home) ? 'home' : team && named(team, away) ? 'away' : null;
    if (!k) continue;
    for (const o of b.outcomes ?? []) {
      const price = parseAmerican(o.oddsAmerican); if (o.status !== 'OPEN' || price == null || o.line == null) continue;
      const x = o.line / 1000;
      if (k !== 'margin') { if (o.type === 'OT_OVER' || o.type === 'OT_UNDER') L.put(k, x, o.type === 'OT_OVER' ? 1 : 2, price); }
      else if (named(o.participant, home)) L.put(k, -x || 0, 1, price); else if (named(o.participant, away)) L.put(k, x, 2, price);
    }
  }
  return L.out();
}
export function bovadaGame(groups: any[], home: string, away: string): GameLadders {
  const L = ladders();
  for (const g of groups) for (const m of g.markets ?? []) {
    if (!/^(Game|Alternate) Lines$/i.test(g.description ?? '') || m.status !== 'O' || m.period?.live || !m.period?.main) continue;
    const d = String(m.description ?? ''), team = /^Total Points - (.+)$/i.exec(d)?.[1];
    const k: keyof GameLadders | null = /^(Point )?Spread$/i.test(d) ? 'margin' : /^Total( Points)?$/i.test(d) ? 'total' : team && named(team, home) ? 'home' : team && named(team, away) ? 'away' : null;
    if (!k) continue;
    for (const o of m.outcomes ?? []) {
      const price = parseAmerican(o.price?.american), x = num(o.price?.handicap); if (o.status !== 'O' || price == null || x == null) continue;
      if (k !== 'margin') { if (o.type === 'O' || o.type === 'U') L.put(k, x, o.type === 'O' ? 1 : 2, price); }
      else if (named(o.description, home)) L.put(k, -x || 0, 1, price); else if (named(o.description, away)) L.put(k, x, 2, price);
    }
  }
  return L.out();
}

const KP = { NBA: 'basketball/nba', NFL: 'american_football/nfl' };
export async function kambiEvents(l: League): Promise<{ id: number; home: string; away: string; start: number; live: boolean }[]> {
  const d = await getJson(`https://eu-offering-api.kambicdn.com/offering/v2018/ub/listView/${KP[l]}/all/all/matches.json?lang=en_US&market=US`, 'Unibet (Kambi)');
  return (d.events ?? []).map((e: any) => {
    const [h, a] = String(e.event.englishName).split(' - ');
    return { id: e.event.id, home: h, away: a, start: Date.parse(e.event.start), live: e.event.state === 'STARTED' };
  });
}
export async function kambiProps(l: League, id: number, resolve: (n: string) => string | null, home: string, away: string) {
  const d = await getJson(`https://eu-offering-api.kambicdn.com/offering/v2018/ub/betoffer/event/${id}.json?lang=en_US&market=US`, 'Unibet (Kambi)');
  const raws: Raw[] = [];
  for (const b of d.betOffers ?? []) {
    if (!/player/i.test(b.betOfferType?.englishName ?? '')) continue;
    const label: string = b.criterion?.englishLabel ?? '';
    const market = kambiMarket(l, label);
    if (!market) continue;
    const plus = /^(\d+)\+ /.exec(label);
    for (const o of b.outcomes ?? []) {
      const price = parseAmerican(o.oddsAmerican);
      if (o.status !== 'OPEN' || !o.participant || price == null) continue;
      const yes = o.type === 'OT_YES' || plus;
      const line = plus ? Number(plus[1]) - 0.5 : ['dd', 'td', 'atd'].includes(market) ? 0.5 : o.line != null ? o.line / 1000 : null;
      if (line == null || o.type === 'OT_NO') continue;
      const side = yes || o.type === 'OT_OVER' ? 'o' : o.type === 'OT_UNDER' ? 'u' : null;
      if (side) raws.push({ name: o.participant, market, line, side, price, mile: !!plus });
    }
  }
  return { ...assemble(raws, resolve), game: kambiGame(d.betOffers ?? [], home, away) };
}

const BP = { NBA: 'basketball/nba', NFL: 'football/nfl' };
const BOV = 'https://www.bovada.lv/services/sports/event/coupon/events/A/description/';
export async function bovadaEvents(l: League): Promise<{ link: string; home: string; away: string; start: number }[]> {
  const d = await getJson<any[]>(`${BOV}${BP[l]}?marketFilterId=def&preMatchOnly=true&eventsLimit=40`, 'Bovada');
  return (d ?? []).flatMap((c) => c.events ?? []).map((e: any) => {
    const [a, h] = String(e.description).split(' @ ');
    return { link: e.link, home: h, away: a, start: e.startTime };
  });
}
export async function bovadaProps(l: League, link: string, resolve: (n: string) => string | null, home: string, away: string) {
  const d = await getJson<any[]>(`${BOV}${link.replace(/^\//, '')}`, 'Bovada');
  const raws: Raw[] = [];
  for (const g of d?.[0]?.events?.[0]?.displayGroups ?? []) for (const m of g.markets ?? []) {
    if (m.status !== 'O' || m.period?.live) continue;
    const mt = /^(.*?) - (.+?)\s*\(([A-Z]{2,4})\)$/.exec(m.description ?? '');
    const per = m.period?.main === false ? `${m.period.description} ` : '';
    if (mt) {
      const market = marketFromLabel(l, per + mt[1].replace(/total|milestones/gi, ''));
      if (!market) continue;
      for (const o of m.outcomes ?? []) {
        const price = parseAmerican(o.price?.american), plus = /(\d+)\+/.exec(o.description ?? '');
        if (o.status !== 'O' || price == null) continue;
        const line = plus ? Number(plus[1]) - 0.5 : num(o.price?.handicap);
        const side = plus || o.type === 'O' ? 'o' : o.type === 'U' ? 'u' : null;
        if (line != null && side) raws.push({ name: mt[2], market, line, side, price, mile: !!plus });
      }
    } else if (/^(anytime touchdown scorer|to record a double.?double|to record a triple.?double)/i.test(m.description ?? '')) {
      const market = marketFromLabel(l, per + m.description);
      if (market) for (const o of m.outcomes ?? []) {
        const price = parseAmerican(o.price?.american);
        if (o.status === 'O' && price != null) raws.push({ name: String(o.description).replace(/\s*\([A-Z]{2,4}\)$/, ''), market, line: 0.5, side: 'o', price, mile: true });
      }
    }
  }
  return { ...assemble(raws, resolve), game: bovadaGame(d?.[0]?.events?.[0]?.displayGroups ?? [], home, away) };
}

const PM_SERIES: Record<League, string> = { NBA: '10345', NFL: '12185' };
const PM_MKT: Record<League, Record<string, string>> = {
  NBA: { points: 'pts', rebounds: 'reb', assists: 'ast', threes: 'tpm', steals: 'stl', blocks: 'blk' },
  NFL: {
    passing_yards: 'passYds', passing_touchdowns: 'passTd', passing_completions: 'cmp',
    passing_interceptions: 'int', passing_attempts: 'passAtt',
    rushing_yards: 'rushYds', rushing_attempts: 'rushAtt',
    receiving_yards: 'recYds', receptions: 'rec',
    anytime_touchdowns: 'atd', longest_reception: 'longRec', longest_rush: 'longRush',
  },
};
const parseJsonList = (x: unknown): string[] => {
  if (Array.isArray(x)) return x.map(String);
  if (typeof x !== 'string') return [];
  try { const a = JSON.parse(x); return Array.isArray(a) ? a.map(String) : []; } catch { return []; }
};
/** Executable ask prices for both outcomes on Polymarket: outcome[0] at bestAsk, outcome[1] at 1 - bestBid. */
export function polyPrices(m: any, maxSpread = 0.15): [number, number] | null {
  if (!m?.active || m.closed || m.acceptingOrders === false) return null;
  const bid = num(m.bestBid), ask = num(m.bestAsk);
  if (bid == null || ask == null || !(bid > 0 && ask < 1 && ask > bid)) return null;
  if (ask - bid > maxSpread) return null;
  const p0 = ask, p1 = 1 - bid;
  if (p0 < 0.02 || p0 > 0.98 || p1 < 0.02 || p1 > 0.98) return null;
  const a0 = toAmerican(1 / p0), a1 = toAmerican(1 / p1);
  return a0 != null && a1 != null ? [a0, a1] : null;
}
/** Polymarket player-prop prices: keeps both sides on tight books, or only the real executable bestAsk when the bid is a thin stub. */
export function polyPropPrices(m: any, maxSpread = 0.15): [number | null, number | null] | null {
  const bid = num(m?.bestBid), ask = num(m?.bestAsk);
  const two = bid != null && ask != null && bid >= 0.06 && ask <= 0.95 && bid >= ask * 0.5 ? polyPrices(m, maxSpread) : null;
  if (two) return two;
  if (!m?.active || m.closed || m.acceptingOrders === false) return null;
  if (ask == null || ask < 0.03 || ask >= 0.95) return null;
  if (bid != null && bid <= 0.05 && ask >= 0.85) return null;
  const a0 = toAmerican(1 / ask);
  return a0 != null ? [a0, null] : null;
}
/** Full-game Polymarket spreads, totals and team totals. Half/quarter markets use different sportsMarketType keys. */
export function polymarketGame(markets: any[], home: string, away: string): GameLadders {
  const L = ladders();
  for (const m of markets) {
    const t = String(m.sportsMarketType ?? '');
    if (t !== 'spreads' && t !== 'totals' && t !== 'team_totals') continue;
    const pr = polyPrices(m, 0.15), outs = parseJsonList(m.outcomes);
    if (!pr || outs.length !== 2) continue;
    if (t === 'spreads') {
      const sm = /^Spread:\s*(.+?)\s*\(([+-]?\d+(?:\.\d+)?)\)$/i.exec(String(m.question ?? ''));
      if (!sm) continue;
      const teamName = sm[1].trim(), sp = Number(sm[2]);
      const i0: 0 | 1 | -1 = named(outs[0], teamName) ? 0 : named(outs[1], teamName) ? 1 : -1;
      if (i0 < 0 || !Number.isFinite(sp)) continue;
      const tp = i0 === 0 ? pr[0] : pr[1], op = i0 === 0 ? pr[1] : pr[0];
      if (named(teamName, home)) { L.put('margin', -sp || 0, 1, tp); L.put('margin', -sp || 0, 2, op); }
      else if (named(teamName, away)) { L.put('margin', sp || 0, 1, op); L.put('margin', sp || 0, 2, tp); }
    } else {
      const x = num(m.line); if (x == null) continue;
      const io = outs.findIndex((o) => /^over$/i.test(o)), iu = outs.findIndex((o) => /^under$/i.test(o));
      if (io < 0 || iu < 0) continue;
      if (t === 'totals') { L.put('total', x, 1, pr[io]); L.put('total', x, 2, pr[iu]); }
      else {
        const tm = /^(.+?)\s+Team Total:/i.exec(String(m.question ?? ''));
        const k = tm ? (named(tm[1], home) ? 'home' : named(tm[1], away) ? 'away' : null) : null;
        if (k) { L.put(k, x, 1, pr[io]); L.put(k, x, 2, pr[iu]); }
      }
    }
  }
  return L.out();
}
export function parsePolymarketProps(l: League, markets: any[], resolve: (n: string) => string | null, home: string, away: string) {
  const raws: Raw[] = [];
  for (const m of markets) {
    const market = PM_MKT[l][String(m.sportsMarketType ?? '')];
    if (!market) continue;
    const pr = polyPropPrices(m, 0.15), outs = parseJsonList(m.outcomes);
    const qm = /^([^:]+):\s*(.+)$/.exec(String(m.question ?? ''));
    if (!pr || outs.length !== 2 || !qm) continue;
    const name = qm[1].trim();
    if (market === 'atd') {
      const iy = outs.findIndex((o) => /^(yes|over)$/i.test(o));
      const p = iy >= 0 ? pr[iy] : null;
      if (p != null) raws.push({ name, market, line: 0.5, side: 'o', price: p, mile: true });
      continue;
    }
    const line = num(m.line);
    if (line == null) continue;
    const io = outs.findIndex((o) => /^(yes|over)$/i.test(o)), iu = outs.findIndex((o) => /^(no|under)$/i.test(o));
    const po = io >= 0 ? pr[io] : null, pu = iu >= 0 ? pr[iu] : null;
    if (po != null) raws.push({ name, market, line, side: 'o', price: po, mile: false });
    if (pu != null) raws.push({ name, market, line, side: 'u', price: pu, mile: false });
  }
  return { ...assemble(raws, resolve, { allowOneSided: true }), game: polymarketGame(markets, home, away) };
}
export async function polymarketEvents(l: League): Promise<{ home: string; away: string; start: number; markets: any[] }[]> {
  const d = await getJson<any[]>(`https://gamma-api.polymarket.com/events?active=true&closed=false&limit=100&series_id=${PM_SERIES[l]}`, 'Polymarket');
  const merged = new Map<string, { home: string; away: string; start: number; markets: any[] }>();
  for (const e of d ?? []) {
    const tm = /^(.+?)\s+vs\.?\s+(.+?)(?:\s*-\s*Player Props)?$/i.exec(String(e.title ?? '').trim());
    const start = Date.parse(e.startTime ?? '');
    if (!tm || !Number.isFinite(start)) continue;
    const away = tm[1].trim(), home = tm[2].trim();
    const k = `${normName(away)}|${normName(home)}|${Math.round(start / 3600e3)}`;
    const cur = merged.get(k) ?? merged.set(k, { home, away, start, markets: [] }).get(k)!;
    if (Array.isArray(e.markets)) cur.markets.push(...e.markets);
  }
  return [...merged.values()];
}

/** Matches a book's event to ours by nickname and start time (within 6 hours). */
export function findEvent<T extends { home: string; away: string; start: number }>(evs: T[], home: string, away: string, start: number): T | undefined {
  const hit = (full: string, nick: string) => normName(full ?? '').endsWith(normName(nick));
  return evs.find((e) => hit(e.home, home) && hit(e.away, away) && Math.abs(e.start - start) < 6 * 3600e3);
}
export { pool };
