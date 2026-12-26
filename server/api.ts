import { playerWeather, weatherFor, weatherPast, weatherWeek } from './weather.ts';
import { fieldMap } from './field.ts';
import { allow } from './allow.ts';
import { sendPhoto } from './photos.ts';
import { arenaList, arenaOf, arenaView } from './arena.ts';
import express, { type Request, type Response } from 'express';
import { statValue, type League } from '../shared/markets.ts';
import * as A from './analytics.ts';
import { admin, counter, enter, people } from './admin.ts';
import { access, auth, guard } from './auth.ts';
import { cloud } from './cloud.ts';
import { oauth } from './oauth.ts';
import { db, kvGet } from './db.ts';
import * as X from './deep.ts';
import * as Z from './tools.ts';
import { health } from './http.ts';
import { seasons } from './ingest.ts';
import { etDay, jobs, loading, nudge } from './jobs.ts';
import { live } from './live.ts';
import { afterCmp, glance, heading, inPlay, PLAYED, tonight, zonesOf } from './now.ts';
import { backtest } from './model.ts';
import { gameCheck, projectGame } from './ratings.ts';
import { byGame, cached, closing, games, leagueGames, lines, onChange, players, season, teams, version, type Game } from './store.ts';

export const api = express.Router();
api.use((_r, _w, n) => { nudge(); n(); });
api.get('/photo/:venue/:w', sendPhoto);
api.use(counter); api.use(auth); api.use(oauth); api.use('/admin', admin); api.use(guard); api.use(people);
const lg = (r: Request): League => (String(r.params.league).toUpperCase() === 'NFL' ? 'NFL' : 'NBA');
const sn = (r: Request, l: League) => { const s = Number(r.params.season); return seasons(l).includes(s) ? s : season(l); };
/** Sends JSON tagged with the data version, so unchanged data costs one tiny 304. */
const send = (key: (r: Request) => string, fn: (r: Request) => unknown) => (r: Request, w: Response) => {
  const tag = `W/"${version}-${access(r)}-${key(r)}"`;
  w.setHeader('ETag', tag); w.setHeader('Cache-Control', 'no-cache');
  if (r.headers['if-none-match'] === tag) { w.status(304).end(); return; }
  const d = fn(r); if (d == null) { w.status(404).json({ error: 'Not found' }); return; }
  w.json(d);
};
/** For answers that come from another service on request. They keep their own time, so they are never cached by data version. */
const fresh = (fn: (r: Request) => Promise<unknown>) => async (r: Request, w: Response) => { w.setHeader('Cache-Control', 'no-cache'); try { const d = await fn(r); if (d == null) { w.status(404).json({ error: 'Not found' }); return; } w.json(d); } catch (e) { w.status(502).json({ error: (e as Error).message }); } };
const url = (r: Request) => encodeURIComponent(r.originalUrl);

api.get('/boot', send(() => `boot-${loading.ready}`, () => ({
  ready: loading.ready,
  teams: [...teams.values()].map((t: any) => ({ league: t.league, abbr: t.abbr, city: t.city, nick: t.nick, name: t.name, color: t.color, alt: t.alt, logo: t.logo, conf: t.conf, div: t.div })),
  players: [...players.values()].filter((p) => p.roster).map((p) => [p.id, p.name, p.pos, p.team, p.inj?.status ?? 0]),
  seasons: { NBA: seasons('NBA'), NFL: seasons('NFL') }, season: { NBA: season('NBA'), NFL: season('NFL') },
})));
const box = (g: Game) => {
  const l = live.get(g.id), rows = g.stats === 2 ? (byGame.get(g.id) ?? []).map((x) => ({ ...A.cardP(x.p), team: x.team, s: slim(x.s) })) : l?.rows.map((x) => { const c = A.cardP(x.player); return { ...c, name: c.name === 'Unknown' ? x.name : c.name, team: x.team, s: slim(x.s) }; });
  return rows ? { rows, src: g.stats === 2 ? 'official' : 'live', ts: l?.ts ?? null } : null;
};
const slim = (s: any) => { const { z, t, pz, rz, rg, px, rx, gx, ...x } = s; return x; };
api.get('/slate/:league', send(url, (r) => {
  const l = lg(r), all = leagueGames(l, season(l)).concat(leagueGames(l, season(l) + 1)).filter((g) => g.state !== 'off');
  const key = (g: Game) => (l === 'NBA' ? etDay(g.start) : g.stype === 3 ? `P${g.week}` : `W${g.week}`);
  const days = cached(`days:${l}`, () => { const m = new Map<string, { k: string; n: number; t: number; stype: number }>(); for (const g of all) { const k = key(g), x = m.get(k); if (x) { x.n++; x.t = Math.min(x.t, g.start); } else m.set(k, { k, n: 1, t: g.start, stype: g.stype }); } return [...m.values()].sort((a, b) => a.t - b.t); });
  const next = all.find((g) => g.state !== 'post' && g.start > Date.now() - 8 * 3600e3), cur = String(r.query.d ?? '') || (next ? key(next) : days.at(-1)?.k ?? '');
  const dayGames = all.filter((g) => key(g) === cur);
  const openIds = dayGames.filter((g) => g.state !== 'post').map((g) => g.id);
  const ladBy = new Map<string, { b: string; ts: number; j: any }[]>();
  if (openIds.length) {
    const ph = openIds.map(() => '?').join(',');
    for (const x of db.prepare(`SELECT game,book b,j,ts FROM gl WHERE game IN (${ph}) ORDER BY book`).all(...openIds) as any[]) {
      const a = ladBy.get(x.game) ?? ladBy.set(x.game, []).get(x.game)!;
      a.push({ b: x.b, ts: x.ts, j: JSON.parse(x.j) });
    }
  }
  return { days, day: cur, now: next ? key(next) : null, games: dayGames.map((g) => ({ ...A.gameCard(g), proj: g.state !== 'post' ? projectGame(g) : null, res: g.state === 'post' ? A.betResult(g, true) : null, now: glance(g), lad: ladBy.get(g.id) ?? [] })) };
}));
api.get('/game/:id', send(url, (r) => {
  const g = games.get(String(r.params.id)); if (!g) return null;
  const l = g.league, s = seasons(l).includes(g.season) ? g.season : season(l), tt = A.teamTable(l, season(l) === g.season ? g.season : s), z = A.zoneTable(l, s), h2h: any[] = [];
  for (const x of games.values()) if (x.league === l && x.state === 'post' && x.id !== g.id && x.start < g.start && ((x.home === g.home && x.away === g.away) || (x.home === g.away && x.away === g.home))) h2h.push({ id: x.id, start: x.start, home: x.home, away: x.away, hs: x.hs, as: x.as, season: x.season, stype: x.stype, ...A.betResult(x, x.home === g.home) });
  const side = (t: string) => ({ row: tt.rows.find((x) => x.team === t) ?? null, form: A.teamForm(l, t, 10, g.start), zone: { off: z.off.get(t) ?? null, def: z.def.get(t) ?? null }, usage: g.state === 'post' ? [] : A.usage(l, t).slice(0, 14), inj: g.state === 'post' ? [] : A.roster(l, t).filter((p) => p.inj).map((p) => ({ ...A.cardP(p.id) })), ats: null });
  const b = g.state === 'pre' ? A.board(l) : null;
  const propsClose: any[] = []; if (g.state === 'post') for (const x of byGame.get(g.id) ?? []) { const m = lines.get(`${g.id}|${x.p}`); if (m) for (const k of Object.keys(m)) { const c = closing(g.id, x.p, k)!; propsClose.push([x.p, k, c.line, c.o, c.u, c.l0]); } }
  // Every spread and total the books hang on this game, and both teams' results this season to hold a line against.
  const lad = g.state !== 'post' ? (db.prepare('SELECT book b,j,ts FROM gl WHERE game=? ORDER BY book').all(g.id) as any[]).map((x) => ({ b: x.b, ts: x.ts, j: JSON.parse(x.j) })) : [];
  const past = (t: string) => (g.state === 'post' ? [] : A.teamForm(l, t, 120, g.start).filter((x) => { const y = games.get(x.id)!; return y.season === g.season && y.stype !== 1; }).map((x) => [x.pf, x.pa, Number(x.home)]));
  return { lad, past: { home: past(g.home), away: past(g.away) }, game: { ...A.gameCard(g), refs: g.j.refs ?? [], att: g.j.att ?? null, tm: g.j.tm ?? null }, cols: tt.cols, home: side(g.home), away: side(g.away), lgZone: z.lg, h2h: h2h.sort((a, b2) => b2.start - a.start).slice(0, 8), proj: projectGame(g), res: g.state === 'post' ? A.betResult(g, true) : null, box: box(g), props: b ? { rows: b.rows.filter((x) => x.g === g.id), players: Object.fromEntries(Object.entries(b.players).filter(([, p]) => p.team === g.home || p.team === g.away)) } : null, close: propsClose, now: g.state === 'in' ? live.get(g.id)?.now ?? null : g.state === 'post' ? { cmp: afterCmp(g), flow: X.flowOf(g.id), plays: [], left: 0, z: zonesOf(g) } : null, play: g.state === 'in' || g.state === 'post' ? inPlay(g.id, l === 'NBA' ? [...PLAYED.NBA, 'stl', 'blk'] : undefined) : [] };
}));
/** Props of the games on now and just finished, next to where each player stands. */
api.get('/play/:league', send(url, (r) => tonight(lg(r))));
/** Without an account the board stops after three props, one player each. */
const firstThree = (l: League) => { const b = A.board(l), seen = new Set<string>(), rows = [...b.rows].filter((x) => x.m === (l === 'NBA' ? 'pts' : 'recYds') && x.over && x.under && x.gr).sort((x, y) => y.books.length - x.books.length || y.line - x.line).filter((x) => !seen.has(x.g) && seen.add(x.g)).slice(0, 3); return { ...b, rows, players: Object.fromEntries(rows.map((x) => [x.p, b.players[x.p]])), locked: b.rows.length - rows.length }; };
api.get('/board/:league', send(url, (r) => ((r as any).trim ? firstThree(lg(r)) : A.board(lg(r)))));
api.get('/player/:id', send(url, (r) => { const v = A.playerView(String(r.params.id)); if (!v) return null; const lv = v.game?.state === 'in' ? live.get(v.game.id)?.rows.find((x) => x.player === r.params.id)?.s ?? null : null; return { ...v, live: lv ? slim(lv) : null }; }));
api.get('/weather/week', fresh(async () => ({ list: (await weatherWeek()).map(({ g, w }) => ({ g: A.gameCard(g), w })), past: weatherPast() })));
api.get('/weather/:id', fresh(async (r) => { const g = games.get(String(r.params.id)); return g ? { w: await weatherFor(g), past: weatherPast() } : null; }));
api.get('/playerwx/:id', fresh(async (r) => { const x = await playerWeather(String(r.params.id)); return x && { ...x, g: x.g && A.gameCard(x.g) }; }));
api.get('/fieldmap/:id', send(url, (r) => fieldMap(String(r.params.id))));
api.get('/arena/:id', send(url, (r) => arenaView(String(r.params.id))));
api.get('/arenas', send(url, () => arenaList()));
api.get('/arenaof/:team', send(url, (r) => arenaOf(String(r.params.team).toUpperCase())));
api.get('/allow/:league/:team', send(url, (r) => allow(lg(r), String(r.params.team).toUpperCase())));
api.get('/foe/:league', send(url, (r) => A.foe(lg(r))));
api.get('/assists/:id/:season', send(url, (r) => A.playerAssists(String(r.params.id), Number(r.params.season))));
api.get('/shots/:id/:season', send(url, (r) => A.playerShots(String(r.params.id), Number(r.params.season))));
api.get('/hist/:game/:player/:market', send(url, (r) => db.prepare('SELECT book b,ts,line l,o,u FROM hist WHERE game=? AND player=? AND market=? ORDER BY ts').all(String(r.params.game), String(r.params.player), String(r.params.market))));
api.get('/teams/:league/:season', send(url, (r) => { const l = lg(r); return A.teamTable(l, sn(r, l)); }));
api.get('/team/:league/:abbr', send(url, (r) => {
  const l = lg(r), t = String(r.params.abbr), s = season(l), T = teams.get(`${l}:${t}`); if (!T) return null;
  const tt = A.teamTable(l, s), z = A.zoneTable(l, s), next = leagueGames(l, s).filter((g) => g.state === 'pre' && g.start > Date.now() - 3600e3 && (g.home === t || g.away === t)).slice(0, 6).map(A.gameCard);
  return { cols: tt.cols, row: tt.rows.find((x) => x.team === t) ?? null, n: tt.rows.length, form: A.teamForm(l, t, 90).filter((x) => games.get(x.id)!.season === s), next, usage: A.usage(l, t), roster: A.roster(l, t).map((p) => ({ ...A.cardP(p.id), jersey: p.jersey, ht: p.ht, age: p.age, exp: p.exp })), zone: { off: z.off.get(t), def: z.def.get(t), lg: z.lg }, dvp: A.dvp(l, s).find((x) => x.team === t)?.c ?? null };
}));
api.get('/leaders/:league/:season', send(url, (r) => { const l = lg(r); return A.leaders(l, sn(r, l)); }));
api.get('/dvp/:league/:season/:last', send(url, (r) => { const l = lg(r), next = Object.fromEntries([...teams.values()].filter((t) => t.league === l).map((t) => { const g = A.upcomingFor(l, t.abbr); return [t.abbr, g ? { id: g.id, opp: g.home === t.abbr ? g.away : g.home, start: g.start } : null]; })); return { pos: A.DVP_POS[l], stats: A.DVP_STATS[l], rows: A.dvp(l, sn(r, l), Math.min(20, Number(r.params.last) || 0)), next }; }));
/** Everyone on the injury report, by player id, for the tags beside names on pages whose own data has none. */
api.get('/tags/:league', send(url, (r) => { const l = lg(r); return Object.fromEntries([...players.values()].filter((p) => p.league === l && p.roster && p.inj).map((p) => [p.id, A.cardP(p.id).inj])); }));
api.get('/injuries/:league', send(url, (r) => { const l = lg(r); return [...players.values()].filter((p) => p.league === l && p.roster && p.inj).map((p) => { const u = A.upcomingFor(l, p.team), a = A.usage(l, p.team).find((x) => x.id === p.id); return { ...A.cardP(p.id), date: p.inj.date, v: a?.v ?? null, next: u ? { id: u.id, opp: u.home === p.team ? u.away : u.home, start: u.start } : null }; }); }));
api.get('/trends/:league', send(url, (r) => { const t = A.trends(lg(r)); if (!(r as any).trim) return t; const list = t.list.slice(0, 3); return { ...t, list, players: Object.fromEntries(list.map((x: any) => [x.p, (t.players as any)[x.p]])), locked: t.list.length - list.length }; }));
/** Live and coming games for the strip along the top. The page trims this to the next days by the reader's own clock. */
api.get('/upcoming/:league', send((r) => `${url(r)}-${Math.floor(Date.now() / 6e5)}`, (r) => { const l = lg(r), now = Date.now(); return [...games.values()].filter((g) => g.league === l && (g.state === 'in' || (g.state === 'pre' && g.start > now - 3600e3)) && g.start < now + 8 * 864e5).sort((a, b) => Number(b.state === 'in') - Number(a.state === 'in') || a.start - b.start).map((g) => { const c = g.odds?.close ?? g.odds?.open; return { id: g.id, start: g.start, state: g.state, home: g.home, away: g.away, hs: g.hs, as: g.as, detail: g.j.detail ?? null, sp: c?.spread ?? null, t: c?.total ?? null, mh: g.odds?.close?.mh ?? null, ma: g.odds?.close?.ma ?? null }; }); }));
/** The front page: one real prop for each of a few games, and how much data sits behind the site. */
api.get('/home', send(() => 'home', () => {
  const n = cached('home:n', () => ({ games: (db.prepare("SELECT count(*) n FROM games WHERE state='post'").get() as any).n, lines: (db.prepare('SELECT count(*) n FROM pg').get() as any).n, shots: (db.prepare('SELECT sum(json_array_length(d)) n FROM shots').get() as any).n }));
  const pick = (l: League) => { const b = A.board(l), ok = b.rows.filter((x) => x.m === (l === 'NBA' ? 'pts' : 'recYds') && x.over && x.under && x.vals.length >= 8).sort((a, z) => Number(z.books.length > 1) - Number(a.books.length > 1) || z.line - a.line), g0 = new Set<string>(), c = ok.filter((x) => !g0.has(x.g) && g0.add(x.g)).slice(0, 4); return c.map((x) => ({ r: x, p: b.players[x.p], g: b.games.find((g) => g.id === x.g) })); };
  const NBA = pick('NBA'), NFL = pick('NFL'), star = NBA[0]?.r.p, sh = star ? A.playerShots(star, season('NBA')) : null;
  return { n: { ...n, props: A.board('NBA').rows.length + A.board('NFL').rows.length, books: new Set([...A.board('NBA').rows, ...A.board('NFL').rows].flatMap((x) => x.books.map((y: any) => y.b))).size }, NBA, NFL, shots: sh?.length ? { list: sh, lg: A.zoneTable('NBA', season('NBA')).lg.z, player: A.cardP(star!) } : null };
}));
api.get('/movers/:league', send(url, (r) => A.movers(lg(r))));
api.get('/lab/:league', send(url, (r) => { const l = lg(r); return { bt: backtest(l), angles: A.angles(l), games: gameCheck(l) }; }));
api.get('/status', (_r, w) => {
  const q = (s: string) => db.prepare(s).all() as any[];
  const c = cached('status', () => ({
    coverage: q("SELECT league,season,count(*) games,sum(stats=2) stats,sum(props=2) props,sum(json_extract(j,'$.mis')) mis FROM games WHERE state='post' AND stype IN (2,3,5) GROUP BY 1,2 ORDER BY 1,2 DESC"),
    pg: q('SELECT count(*) n FROM pg')[0].n, shots: q('SELECT sum(json_array_length(d)) n FROM shots')[0].n, lines: q('SELECT book,count(*) n,max(ts) ts FROM lines GROUP BY 1'), hist: q('SELECT count(*) n FROM hist')[0].n,
    noSplit: q("SELECT league,count(*) n,sum(json_extract(s,'$.q') IS NULL) miss FROM pg JOIN games g ON g.id=game WHERE json_extract(s,'$.dnp') IS NULL GROUP BY 1"),
  }));
  w.json({ accounts: cloud.on ? { online: true, last: cloud.last, waiting: cloud.waiting(), ok: !cloud.error } : { online: false }, ...c, version, now: Date.now(), loading, jobs, health, unmatched: { NBA: kvGet('unmatched:NBA') ?? [], NFL: kvGet('unmatched:NFL') ?? [] }, live: [...live.keys()] });
});
api.get('/flow/:id', send(url, (r) => { const g = games.get(String(r.params.id)); return g ? { game: A.gameCard(g), flow: X.flowOf(g.id) } : null; }));
api.get('/more/:id', send(url, (r) => X.more(String(r.params.id))));
api.get('/advanced/:league/:season', send(url, (r) => { const l = lg(r); return X.advanced(l, sn(r, l)); }));
api.get('/lineups/:team', send(url, (r) => (teams.has(`NBA:${r.params.team}`) ? X.lineups(String(r.params.team), season('NBA')) : null)));
api.get('/firsts/:league', send(url, (r) => X.firsts(lg(r))));
api.get('/refs/:league/:season', send(url, (r) => { const l = lg(r); return X.refs(l, r.params.season === 'all' ? 0 : sn(r, l)); }));
api.get('/pairs/:id', send(url, (r) => X.pairs(String(r.params.id))));
api.get('/power/:league', send(url, (r) => X.power(lg(r))));
api.get('/quarters/:league', send(url, (r) => { const l = lg(r); return X.quarters(l, season(l)); }));
api.get('/sheet/:league', send(url, (r) => X.sheet(lg(r))));
api.get('/tester/:league', send(url, (r) => {
  const l = lg(r), rules: Record<string, [number | null, number | null]> = {}, num = (x: string | undefined) => (x == null || x === '' || !Number.isFinite(Number(x)) ? null : Number(x));
  for (const x of String(r.query.f ?? '').split('!')) { const i = x.indexOf(':'); if (i < 1) continue; const [a, b] = x.slice(i + 1).split('~'); rules[x.slice(0, i)] = [num(a), num(b)]; }
  return Z.runTest(Z.rows(l), r.query.side === 'under' ? 'under' : 'over', rules, String(r.query.m ?? '').split(',').filter(Boolean));
}));
api.get('/testmeta/:league', send(url, (r) => Z.meta(lg(r))));
api.get('/alts/:league/:market', send(url, (r) => Z.alts(lg(r), String(r.params.market))));
api.get('/roles/:league/:n', send(url, (r) => Z.roles(lg(r), Math.min(10, Math.max(2, Number(r.params.n) || 5)))));
api.get('/boost/:league', send(url, (r) => Z.boost(lg(r))));
api.post('/together', express.json({ limit: '50kb' }), (r, w) => { const a = (Array.isArray(r.body?.legs) ? r.body.legs.slice(0, 15) : []).filter((x: any) => x && typeof x.p === 'string' && typeof x.m === 'string' && Number.isFinite(x.line)).map((x: any) => ({ g: String(x.g), p: x.p, m: x.m, side: x.side === 'under' ? 'under' : 'over', line: Number(x.line) })); w.json(X.together(a)); });
api.get('/loading', (_r, w) => { w.setHeader('Cache-Control', 'no-store'); w.json(loading); });
/** Results for saved bets: game state, the player's line, and the closing number to compare your price against. */
api.post('/track', express.json({ limit: '200kb' }), (r, w) => {
  const refs = Array.isArray(r.body?.refs) ? r.body.refs.slice(0, 1000) : [], out: Record<string, any> = {};
  for (const x of refs) {
    const g = games.get(String(x?.g)); if (!g) continue;
    const e = (out[g.id] ??= { state: g.state, start: g.start, detail: g.j.detail ?? null, home: g.home, away: g.away, hs: g.hs, as: g.as, q: g.j.q ?? null, close: g.state === 'pre' ? null : g.odds?.close ?? null, final: g.state === 'post', ts: live.get(g.id)?.ts ?? null, on: Object.values(live.get(g.id)?.now?.court ?? {}).flatMap((c) => c.p), p: {} });
    if (!x.p) continue;
    const pid = String(x.p), s = byGame.get(g.id)?.find((y) => y.p === pid)?.s ?? live.get(g.id)?.rows.find((y) => y.player === pid)?.s ?? null, lm = lines.get(`${g.id}|${pid}`);
    e.p[pid] = { s: s ? slim(s) : null, official: g.stats === 2, listed: !!byGame.get(g.id)?.some((y) => y.p === pid), line: lm ? Object.fromEntries(Object.keys(lm).map((m) => { const c = closing(g.id, pid, m)!; return [m, [c.line, c.o, c.u]]; })) : {}, e: e.p[pid]?.e ?? {} };
    if (g.state === 'in' && s && !s.dnp && typeof x.m === 'string' && !x.m.includes('.')) { const v = statValue(g.league, s, x.m), h = v == null ? null : heading(g.league, pid, x.m, v, Number(s.min) || 0, live.get(g.id)?.now?.left ?? 0); e.p[pid].e[x.m] = h == null ? null : Math.round(h * 10) / 10; }
  }
  w.json(out);
});
api.get('/stream', (r, w) => {
  w.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  const push = () => { w.write(`data: ${version}\n\n`); (w as any).flush?.(); };
  push(); const off = onChange(push), left = enter(r), t = setInterval(() => { w.write(': ok\n\n'); (w as any).flush?.(); }, 25000);
  r.on('close', () => { off(); left(); clearInterval(t); });
});
api.use((_r, w) => { w.status(404).json({ error: 'Not found' }); });
