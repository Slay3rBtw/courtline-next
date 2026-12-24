import type { League } from '../shared/markets.ts';
import { db, kvGet, kvSet, tx } from './db.ts';
import { getJson, pool } from './http.ts';
import { parseFlow } from './flow.ts';
import { parseOdds, parseSummary, type PgRow } from './nba.ts';
import { buildNfl, csv, nflFile, parsePbp, parseSchedule, type NflFlow } from './nfl.ts';
import { bovadaEvents, bovadaProps, espnProps, findEvent, kambiEvents, kambiProps, parsePolymarketProps, polymarketEvents, type BookResult } from './props.ts';
import type { GameLadders } from '../shared/gameline.ts';
import { abbr, normName } from './teams.ts';

const SITE = 'https://site.api.espn.com/apis/site/v2/sports/';
export const SPORT = { NBA: 'basketball/nba', NFL: 'football/nfl' } as const;
export const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);

const now = () => Date.now();
/** ESPN season year: NBA 2027 means 2026-27, NFL 2026 means the 2026 season. */
export const currentSeason = (l: League, d = new Date()) => (l === 'NBA' ? (d.getUTCMonth() >= 8 ? d.getUTCFullYear() + 1 : d.getUTCFullYear()) : d.getUTCMonth() >= 7 ? d.getUTCFullYear() : d.getUTCFullYear() - 1);
const KEEP = Math.max(1, Number(process.env.SEASONS || 3));
/** Raised when finished games need reading again because more is taken from them. */
const NBA_V = 3;
/** Raised when the NFL stats hold more than before, so every season is read again once. */
export const NFL_V = 3;
export const seasons = (l: League) => Array.from({ length: KEEP }, (_, i) => currentSeason(l) - i);

const q = {
  player: db.prepare(`INSERT INTO players(id,league,name,pos,team,j,seen) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
    name=excluded.name, pos=CASE WHEN length(excluded.pos)>=length(players.pos) OR excluded.seen>=players.seen THEN COALESCE(NULLIF(excluded.pos,''),players.pos) ELSE players.pos END,
    team=CASE WHEN excluded.seen>=players.seen THEN excluded.team ELSE players.team END, j=CASE WHEN excluded.seen>=players.seen THEN json_patch(COALESCE(players.j,'{}'),excluded.j) ELSE players.j END, seen=max(players.seen,excluded.seen)`),
  game: db.prepare(`INSERT INTO games(id,league,season,stype,week,start,state,home,away,hs,aws,odds,j) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
    season=excluded.season,stype=excluded.stype,week=COALESCE(excluded.week,games.week),start=excluded.start,state=excluded.state,home=excluded.home,away=excluded.away,hs=COALESCE(excluded.hs,games.hs),aws=COALESCE(excluded.aws,games.aws),
    odds=COALESCE(excluded.odds,games.odds), j=json_patch(COALESCE(games.j,'{}'),excluded.j)`),
  pg: db.prepare('INSERT OR REPLACE INTO pg VALUES(?,?,?,?,?,?)'),
  shots: db.prepare('INSERT OR REPLACE INTO shots VALUES(?,?,?)'),
  asts: db.prepare('INSERT OR REPLACE INTO asts VALUES(?,?,?)'),
  line: db.prepare(`INSERT INTO lines VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(game,player,market,book) DO UPDATE SET line=excluded.line,o=excluded.o,u=excluded.u,
    l0=COALESCE(lines.l0,excluded.l0),o0=COALESCE(lines.o0,excluded.o0),u0=COALESCE(lines.u0,excluded.u0),ts=excluded.ts`),
  cur: db.prepare('SELECT line,o,u FROM lines WHERE game=? AND player=? AND market=? AND book=?'),
  hist: db.prepare('INSERT OR REPLACE INTO hist VALUES(?,?,?,?,?,?,?,?)'),
  flow: db.prepare('INSERT OR REPLACE INTO flow VALUES(?,?)'),
  alt: db.prepare('INSERT OR REPLACE INTO alts VALUES(?,?,?,?,?)'),
};

function putRows(game: string, rows: PgRow[], seen: number, l: League) {
  for (const r of rows) {
    const eid = r.player.slice(4);
    q.player.run(r.player, l, r.name, r.pos, r.team, JSON.stringify({ ...(r.jersey ? { jersey: r.jersey } : {}), ...(/^\d+$/.test(eid) ? { eid } : {}) }), seen);
    q.pg.run(game, r.player, r.team, r.opp, r.home, JSON.stringify(r.s));
  }
}

export async function syncTeams() {
  for (const l of ['NBA', 'NFL'] as League[]) {
    const d = await getJson(`${SITE}${SPORT[l]}/teams?limit=40`, 'ESPN');
    const st = await getJson(`https://site.api.espn.com/apis/v2/sports/${SPORT[l]}/standings?level=3`, 'ESPN').catch(() => null);
    const div = new Map<string, any>();
    const walk = (n: any, path: string[]) => {
      for (const c of n?.children ?? []) walk(c, [...path, c.name]);
      for (const e of n?.standings?.entries ?? []) div.set(e.team.id, { conf: path[0], div: path[1], st: Object.fromEntries(e.stats.map((s: any) => [s.name, s.displayValue])) });
    };
    if (st) walk(st, []);
    tx(() => {
      for (const { team: t } of d.sports[0].leagues[0].teams) {
        const x = div.get(t.id) ?? {};
        db.prepare('INSERT OR REPLACE INTO teams VALUES(?,?,?,?)').run(l, abbr(l, t.abbreviation), t.id, JSON.stringify({ city: t.location, nick: t.name, name: t.displayName, color: '#' + (t.color || '444444'), alt: '#' + (t.alternateColor || 'cccccc'), logo: t.logos?.[0]?.href, conf: x.conf ?? null, div: x.div ?? null, st: x.st ?? null }));
      }
    });
  }
}

/** Current rosters give each player's current team, position, jersey and headshot. */
export async function syncRosters(l: League) {
  const teams = db.prepare('SELECT abbr,eid FROM teams WHERE league=?').all(l) as any[];
  const res = await pool(teams, 6, (t) => getJson(`${SITE}${SPORT[l]}/teams/${t.eid}/roster`, 'ESPN'));
  const OFF = new Set(['QB', 'RB', 'FB', 'WR', 'TE', 'PK', 'K']);
  tx(() => {
    const on = new Set<string>();
    res.forEach((d, i) => {
      if (!d) return;
      const list = l === 'NBA' ? d.athletes : d.athletes.flatMap((g: any) => g.items ?? []);
      for (const a of list ?? []) {
        const pos = a.position?.abbreviation === 'PK' ? 'K' : a.position?.abbreviation ?? '';
        if (l === 'NFL' && !OFF.has(pos)) continue;
        const id = `${l}:${a.id}`; on.add(id);
        q.player.run(id, l, a.displayName, pos, teams[i].abbr, JSON.stringify({ eid: String(a.id), jersey: a.jersey ?? null, ht: a.displayHeight ?? null, wt: a.displayWeight ?? null, age: a.age ?? null, exp: a.experience?.years ?? null, roster: 1 }), now());
      }
    });
    if (res.every(Boolean)) for (const r of db.prepare("SELECT id FROM players WHERE league=? AND json_extract(j,'$.roster')=1").all(l) as any[]) if (!on.has(r.id)) db.prepare("UPDATE players SET j=json_patch(j,'{\"roster\":0}') WHERE id=?").run(r.id);
  });
  if (l === 'NBA') await syncDepth(teams);
}
/** ESPN rosters only say G/F/C. Depth charts give PG/SG/SF/PF/C. */
async function syncDepth(teams: any[]) {
  const res = await pool(teams, 6, (t) => getJson(`${SITE}basketball/nba/teams/${t.eid}/depthcharts`, 'ESPN'));
  const best = new Map<string, [number, string]>();
  for (const d of res) for (const c of d?.depthchart ?? []) for (const p of Object.values<any>(c.positions ?? {})) (p.athletes ?? []).forEach((a: any, i: number) => {
    const ps = p.position?.abbreviation, cur = best.get(a.id);
    if (['PG', 'SG', 'SF', 'PF', 'C'].includes(ps) && (!cur || i < cur[0])) best.set(a.id, [i, ps]);
  });
  tx(() => { for (const [id, [depth, p]] of best) db.prepare('UPDATE players SET j=json_patch(j,?) WHERE id=?').run(JSON.stringify({ pos5: p, depth: depth + 1 }), `NBA:${id}`); });
}

export async function syncInjuries(l: League) {
  const d = await getJson(`${SITE}${SPORT[l]}/injuries`, 'ESPN');
  tx(() => {
    db.prepare('UPDATE players SET inj=NULL WHERE league=?').run(l);
    for (const t of d.injuries ?? []) for (const x of t.injuries ?? []) {
      const eid = /id\/(\d+)/.exec(x.athlete?.links?.[0]?.href ?? '')?.[1] ?? /full\/(\d+)/.exec(x.athlete?.headshot?.href ?? '')?.[1];
      if (!eid || x.status === 'Active') continue;
      db.prepare('UPDATE players SET inj=? WHERE id=?').run(JSON.stringify({ status: x.status, note: x.shortComment ?? null, more: x.longComment ?? null, fs: x.details?.fantasyStatus?.abbreviation ?? null, date: x.date ?? null, back: x.details?.returnDate ?? null, part: x.details ? [x.details.side, x.details.type, x.details.detail].filter((v: string, n: number, a: string[]) => v && v !== 'Not Specified' && a.indexOf(v) === n).join(' ') : null }), `${l}:${eid}`);
    }
  });
}

function putEvent(l: League, e: any): { id: string; state: string } | null {
  const c = e.competitions?.[0];
  const h = c?.competitors?.find((x: any) => x.homeAway === 'home'), a = c?.competitors?.find((x: any) => x.homeAway === 'away');
  if (!h?.team?.abbreviation || !a?.team?.abbreviation || !db.prepare('SELECT 1 FROM teams WHERE league=? AND abbr=?').get(l, abbr(l, h.team.abbreviation))) return null;
  const st = e.status?.type ?? c.status?.type, pre = st.state === 'pre';
  const off = /POSTPONED|CANCELED/.test(st.name ?? '');
  const id = `${l}:${e.id}`, state = off ? 'off' : st.state;
  const od = pre ? parseOdds(c.odds) : null;
  const j: any = { venue: c.venue?.fullName ?? null, city: c.venue?.address?.city ?? null, tv: c.broadcasts?.flatMap((b: any) => b.names).slice(0, 3) ?? [], detail: st.shortDetail, period: e.status?.period ?? 0, clock: e.status?.displayClock ?? null, note: c.notes?.[0]?.headline ?? null };
  if (!pre) j.q = { home: (h.linescores ?? []).map((x: any) => Number(x.value ?? x.displayValue)), away: (a.linescores ?? []).map((x: any) => Number(x.value ?? x.displayValue)) };
  for (const [k, t] of [['homeRec', h], ['awayRec', a]] as const) j[k] = t.records?.find((r: any) => r.type === 'total')?.summary ?? null;
  q.game.run(id, l, e.season?.year, e.season?.type, e.week?.number ?? null, Date.parse(e.date), state, abbr(l, h.team.abbreviation), abbr(l, a.team.abbreviation), pre ? null : Number(h.score), pre ? null : Number(a.score), od ? JSON.stringify(od) : null, JSON.stringify(j));
  return { id, state };
}
export async function syncScoreboard(l: League, dates: string): Promise<{ id: string; state: string }[]> {
  const d = await getJson(`${SITE}${SPORT[l]}/scoreboard?dates=${dates}&limit=500`, 'ESPN');
  return tx(() => (d.events ?? []).map((e: any) => putEvent(l, e)).filter(Boolean)) as any;
}

async function nbaSchedule(season: number) {
  const months: string[] = [];
  for (let m = 10; m <= 18; m++) { const y = m > 12 ? season : season - 1; const k = `${y}${String(m > 12 ? m - 12 : m).padStart(2, '0')}`; if (Date.parse(`${k.slice(0, 4)}-${k.slice(4)}-01`) < now() + 35 * 864e5) months.push(k); }
  await pool(months, 4, (m) => syncScoreboard('NBA', m));
}

/** Loads the box score, play-by-play, final line and closing props for one finished game. */
export async function ingestNbaGame(id: string) {
  const d = await getJson(`${SITE}basketball/nba/summary?event=${id.slice(4)}`, 'ESPN');
  const p = parseSummary(d);
  if (!p.rows.some((r) => r.s.min > 0)) return 0;
  const od = parseOdds(d.pickcenter);
  const g = db.prepare('SELECT start FROM games WHERE id=?').get(id) as any, fl = parseFlow(d, p.rows);
  const c = d.header.competitions[0], hs = Number(c.competitors.find((x: any) => x.homeAway === 'home').score), as = Number(c.competitors.find((x: any) => x.homeAway === 'away').score);
  tx(() => {
    putRows(id, p.rows, g.start, 'NBA');
    for (const s of p.shots) q.shots.run(id, s.player, JSON.stringify(s.d.map((x) => [x[0], x[1], x[2], x[3], x[4], x[6]])));
    for (const s of p.assists) q.asts.run(id, s.player, JSON.stringify(s.d));
    db.prepare("UPDATE games SET stats=2, hs=?, aws=?, odds=COALESCE(?,odds), j=json_patch(COALESCE(j,'{}'),?) WHERE id=?").run(hs, as, od ? JSON.stringify(od) : null, JSON.stringify({ q: p.q, tm: p.team, mis: p.mismatches, refs: d.gameInfo?.officials?.map((o: any) => o.displayName) ?? [], att: d.gameInfo?.attendance ?? null, v: NBA_V }), id);
    if (fl) q.flow.run(id, JSON.stringify(fl));
  });
  return 1;
}

export function putBook(game: string, book: string, r: BookResult, o: { hist?: boolean; alts?: boolean } = {}) {
  let changed = 0;
  const ts = now();
  tx(() => {
    for (const x of r.quotes) {
      const prev = o.hist ? (q.cur.get(game, x.player, x.market, book) as any) : null;
      const same = prev && prev.line === x.line && prev.o === x.o && prev.u === x.u;
      if (!same) {
        changed++;
        if (o.hist) q.hist.run(game, x.player, x.market, book, ts, x.line, x.o, x.u);
      }
      q.line.run(game, x.player, x.market, book, x.line, x.o, x.u, x.l0 ?? x.line, x.o0 ?? x.o, x.u0 ?? x.u, o.hist ? ts : x.ts ?? ts);
    }
    // A quote the book has taken down is no longer a price you can bet.
    if (o.hist && r.quotes.length) db.prepare('DELETE FROM lines WHERE game=? AND book=? AND ts<?').run(game, book, ts);
    if (o.alts) for (const [p, a] of r.alts) q.alt.run(game, p, book, JSON.stringify(a), ts);
    if (o.alts && r.alts.size) db.prepare('DELETE FROM alts WHERE game=? AND book=? AND ts<?').run(game, book, ts);
  });
  return changed;
}

/** A book's spreads and totals for one game. A book that has taken them all down leaves none behind. */
function putGame(game: string, book: string, x: GameLadders = {}) {
  const j = JSON.stringify(x), was = db.prepare('SELECT j FROM gl WHERE game=? AND book=?').get(game, book) as { j: string } | undefined;
  if (j === '{}') db.prepare('DELETE FROM gl WHERE game=? AND book=?').run(game, book); else db.prepare('INSERT OR REPLACE INTO gl VALUES(?,?,?,?)').run(game, book, j, now());
  return Number((was?.j ?? '{}') !== j);
}

export async function ingestProps(id: string) {
  const l = id.slice(0, 3) as League;
  const r = await espnProps(l, id.slice(4));
  if (r) putBook(id, r.book, r.r);
  db.prepare('UPDATE games SET props=? WHERE id=?').run(r ? 2 : 1, id);
}

/** Current prices for upcoming games, from every book that has them. */
export async function syncLines(l: League, hours = l === 'NBA' ? 72 : 168) {
  const games = db.prepare("SELECT id,home,away,start FROM games WHERE league=? AND state='pre' AND start BETWEEN ? AND ? ORDER BY start").all(l, now(), now() + hours * 3600e3) as any[];
  if (!games.length) return 0;
  const nick = new Map((db.prepare('SELECT abbr,j FROM teams WHERE league=?').all(l) as any[]).map((t) => [t.abbr, JSON.parse(t.j).nick as string]));
  const names = new Map<string, Map<string, string | null>>();
  for (const p of db.prepare("SELECT id,name,team FROM players WHERE league=? AND json_extract(j,'$.roster')=1").all(l) as any[]) {
    const m = names.get(p.team) ?? names.set(p.team, new Map()).get(p.team)!, k = normName(p.name);
    m.set(k, m.has(k) ? null : p.id); // Two players with one name on one team: refuse to guess.
  }
  const [kv, bv, pv] = await Promise.all([kambiEvents(l).catch(() => []), bovadaEvents(l).catch(() => []), polymarketEvents(l).catch(() => [])]);
  let changed = 0; const miss = new Set<string>();
  await pool(games, 4, async (g) => {
    const resolve = (n: string) => {
      const k = normName(n), hit = names.get(g.home)?.get(k) ?? names.get(g.away)?.get(k); if (hit) return hit;
      // Alexandre Sarr and Alex Sarr: same last name, same first three letters, and only one such player in the game.
      const [f, ...rest] = k.split(' '), last = rest.join(' '); if (!last) return null;
      const near = [g.home, g.away].flatMap((t) => [...(names.get(t) ?? [])]).filter(([x, id]) => id && x.endsWith(` ${last}`) && x.slice(0, 3) === f.slice(0, 3));
      return near.length === 1 ? near[0][1] : null;
    };
    const h = nick.get(g.home)!, a = nick.get(g.away)!;
    const k = findEvent(kv.filter((e) => !e.live), h, a, g.start), b = findEvent(bv, h, a, g.start), pm = findEvent(pv, h, a, g.start);
    const jobs: Promise<void>[] = [espnProps(l, g.id.slice(4)).then((r) => { if (r) changed += putBook(g.id, r.book, r.r, { hist: true, alts: true }); })];
    if (k) jobs.push(kambiProps(l, k.id, resolve, h, a).then((r) => { r.unmatched.forEach((x) => miss.add(x)); changed += putBook(g.id, 'Unibet', r, { hist: true, alts: true }) + putGame(g.id, 'Unibet', r.game); }));
    if (b) jobs.push(bovadaProps(l, b.link, resolve, h, a).then((r) => { r.unmatched.forEach((x) => miss.add(x)); changed += putBook(g.id, 'Bovada', r, { hist: true, alts: true }) + putGame(g.id, 'Bovada', r.game); }));
    if (pm) jobs.push(Promise.resolve().then(() => { const r = parsePolymarketProps(l, pm.markets, resolve, h, a); r.unmatched.forEach((x) => miss.add(x)); changed += putBook(g.id, 'Polymarket', r, { hist: true, alts: true }) + putGame(g.id, 'Polymarket', r.game); }));
    for (const r of await Promise.allSettled(jobs)) if (r.status === 'rejected') console.warn('[lines]', r.reason?.message);
  });
  kvSet(`unmatched:${l}`, [...miss].filter((x) => !/ - \d[QH]$|Defense\s*$/.test(x)));
  return changed;
}

export async function backfillNba(season: number, onProgress?: () => void, onEach?: (done: number, total: number) => void) {
  await nbaSchedule(season);
  const todo = db.prepare("SELECT id FROM games WHERE league='NBA' AND season=? AND state='post' AND stype IN (2,3,5) AND (stats<2 OR COALESCE(json_extract(j,'$.v'),1)<?) ORDER BY start DESC").all(season, NBA_V) as any[];
  log(`NBA ${season}: ${todo.length} games to load`);
  let n = 0;
  await pool(todo, 8, async (g) => { await ingestNbaGame(g.id); n++; onEach?.(n, todo.length); if (n % 100 === 0) { log(`NBA ${season}: ${n}/${todo.length}`); onProgress?.(); } });
  onProgress?.();
}
export async function backfillProps(l: League, season: number, onEach?: (done: number, total: number) => void) {
  const todo = db.prepare("SELECT id FROM games WHERE league=? AND season=? AND state='post' AND stype IN (2,3,5) AND props=0 ORDER BY start DESC").all(l, season) as any[];
  log(`${l} ${season}: closing props for ${todo.length} games`);
  let n = 0;
  await pool(todo, 8, async (g) => { await ingestProps(g.id); n++; onEach?.(n, todo.length); if (n % 100 === 0) log(`${l} ${season} props: ${n}/${todo.length}`); });
}

export async function syncNfl(list = seasons('NFL')) {
  const sched = parseSchedule(await nflFile('schedules/games.csv'), list);
  const ids = new Map<string, string>(), pfr = new Map<string, string>(), gsis = new Map<string, string>(), home = new Map<string, string>(), eid = new Map<string, NonNullable<(typeof sched)[number]>>();
  for (const p of csv(await nflFile('players/players.csv'), ['gsis_id', 'espn_id', 'pfr_id'])) { if (p.gsis_id) { if (p.espn_id) ids.set(p.gsis_id, String(Number(p.espn_id))); if (p.pfr_id) { pfr.set(p.gsis_id, p.pfr_id); gsis.set(p.pfr_id, p.gsis_id); } } }
  tx(() => {
    for (const g of sched) {
      home.set(g.gid, g.home); eid.set(g.gid, g);
      const id = `NFL:${g.eid}`, ex = db.prepare('SELECT odds,state FROM games WHERE id=?').get(id) as any;
      const done = g.hs != null;
      q.game.run(id, 'NFL', g.season, g.stype, g.week, g.start, done ? 'post' : ex?.state ?? 'pre', g.home, g.away, g.hs, g.as, !g.odds || (ex?.odds && !done) ? null : JSON.stringify(g.odds), JSON.stringify(g.j));
    }
  });
  for (const s of list) {
    if (s !== currentSeason('NFL') && kvGet(`nfl:${s}`) === NFL_V) continue;
    const [st, sn, pb] = await Promise.all([nflFile(`stats_player/stats_player_week_${s}.csv`), nflFile(`snap_counts/snap_counts_${s}.csv`).catch(() => null), nflFile(`pbp/play_by_play_${s}.csv.gz`).catch(() => null)]);
    const tm = new Map<string, any>();
    for (const r of csv(await nflFile(`stats_team/stats_team_week_${s}.csv`), ['game_id', 'team', 'passing_epa', 'rushing_epa', 'passing_first_downs', 'rushing_first_downs', 'receiving_first_downs', 'penalties', 'penalty_yards', 'def_sacks', 'def_interceptions', 'passing_yards', 'rushing_yards', 'attempts', 'carries', 'passing_interceptions', 'fumbles_lost_total'])) {
      const n = (x: string) => Number(x) || 0;
      (tm.get(r.game_id) ?? tm.set(r.game_id, {}).get(r.game_id))[abbr('NFL', r.team)] = { pepa: Math.round(n(r.passing_epa) * 100) / 100, repa: Math.round(n(r.rushing_epa) * 100) / 100, fd: n(r.passing_first_downs) + n(r.rushing_first_downs), pen: n(r.penalties), sacks: n(r.def_sacks), to: n(r.passing_interceptions) + n(r.fumbles_lost_total), pass: n(r.passing_yards), rush: n(r.rushing_yards), att: n(r.attempts), car: n(r.carries) };
    }
    const flows = new Map<string, NflFlow>(), rows = buildNfl(st, sn, pb ? parsePbp(pb, flows) : null, (g) => `NFL:${ids.get(g) ?? g}`, (g) => pfr.get(g), (g) => home.get(g), (x) => gsis.get(x));
    tx(() => {
      for (const { gid, row } of rows) {
        const g = eid.get(gid);
        if (g) putRows(`NFL:${g.eid}`, [row], g.start, 'NFL');
      }
      for (const [gid, t] of tm) { const g = eid.get(gid); if (g) db.prepare("UPDATE games SET j=json_patch(j,?) WHERE id=?").run(JSON.stringify({ tm: t }), `NFL:${g.eid}`); }
      for (const [gid, f] of flows) {
        const g = eid.get(gid), n = f.sc.length; if (!g || g.hs == null || f.sc[n - 2] !== g.hs || f.sc[n - 1] !== g.as) continue;
        const own = <T extends { p: string } | null>(x: T): T => (x ? { ...x, p: `NFL:${ids.get(x.p) ?? x.p}` } : x); f.first = own(f.first); for (const t of Object.keys(f.tf)) f.tf[t] = own(f.tf[t]);
        q.flow.run(`NFL:${g.eid}`, JSON.stringify(f));
      }
      db.prepare("UPDATE games SET stats=2 WHERE league='NFL' AND season=? AND id IN (SELECT DISTINCT game FROM pg)").run(s);
    });
    kvSet(`nfl:${s}`, NFL_V);
    log(`NFL ${s}: ${rows.length} player games`);
  }
  await syncNgs(list, (g) => `NFL:${ids.get(g) ?? g}`).catch((e) => console.warn('[tracking]', (e as Error).message));
}
/** Season totals from the NFL's player tracking, published for players with enough attempts. */
const NGS: Record<string, string[]> = {
  receiving: ['avg_cushion', 'avg_separation', 'avg_intended_air_yards', 'percent_share_of_intended_air_yards', 'avg_yac', 'avg_expected_yac', 'avg_yac_above_expectation', 'catch_percentage', 'targets'],
  rushing: ['efficiency', 'percent_attempts_gte_eight_defenders', 'avg_time_to_los', 'rush_yards_over_expected', 'rush_yards_over_expected_per_att', 'rush_pct_over_expected', 'rush_attempts'],
  passing: ['avg_time_to_throw', 'avg_completed_air_yards', 'avg_intended_air_yards', 'aggressiveness', 'avg_air_yards_to_sticks', 'completion_percentage_above_expectation', 'expected_completion_percentage', 'passer_rating', 'attempts'],
};
async function syncNgs(list: number[], idOf: (g: string) => string) {
  for (const [k, f] of Object.entries(NGS)) {
    const t = await nflFile(`nextgen_stats/ngs_${k}.csv.gz`);
    tx(() => { for (const r of csv(t, ['season', 'season_type', 'week', 'player_gsis_id', ...f])) if (r.week === '0' && r.season_type === 'REG' && list.includes(Number(r.season))) db.prepare('INSERT OR REPLACE INTO ngs VALUES(?,?,?,?)').run(Number(r.season), idOf(r.player_gsis_id), k, JSON.stringify(Object.fromEntries(f.filter((x) => r[x] !== '').map((x) => [x, Math.round(Number(r[x]) * 100) / 100])))); });
  }
}
