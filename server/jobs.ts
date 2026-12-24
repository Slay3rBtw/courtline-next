import type { League } from '../shared/markets.ts';
import { db, kvGet, kvSet } from './db.ts';
import { getJson } from './http.ts';
import { backfillNba, backfillProps, ingestNbaGame, ingestProps, log, seasons, syncInjuries, syncLines, syncNfl, syncRosters, syncScoreboard, syncTeams } from './ingest.ts';
import { live, syncLive } from './live.ts';
import { bump, games, loadAll, loadGames, loadLines, loadPg, loadPlayers, loadTeams } from './store.ts';

const MIN = 60e3, H = 60 * MIN, L: League[] = ['NBA', 'NFL'];
export const jobs: Record<string, { last: number | null; next: number | null; ms: number; error: string | null; running: boolean }> = {};
/** `ready` turns true once this season, the rosters and today's prices are in. Older seasons follow while the site is in use. */
export const loading = { active: false, ready: false, step: '', done: 0, total: 0 };
export const etDay = (t: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(t);

const runs = new Map<string, () => Promise<void>>();
/** Starts a job early. Says no when it is already running. */
export const runNow = (name: string) => { const f = runs.get(name); if (!f || jobs[name].running) return false; f(); return true; };
/** After the computer sleeps, or a host pauses the site, timers lag behind the clock. Anything overdue starts right away. */
export const nudge = () => { const t = Date.now(); for (const [name, j] of Object.entries(jobs)) if (!j.running && j.next != null && t > j.next + 5e3) runNow(name); };
/** Runs a job, then schedules the next run once it finishes, so runs never overlap. */
function every(name: string, ms: () => number, fn: () => Promise<unknown>, delay = 0) {
  const j = (jobs[name] = { last: null, next: Date.now() + delay, ms: 0, error: null, running: false } as (typeof jobs)[string]);
  let t0: NodeJS.Timeout;
  const run = async () => {
    clearTimeout(t0); const t = Date.now(); j.running = true;
    try { await fn(); j.error = null; j.last = Date.now(); kvSet(`job:${name}`, j.last); } catch (e) { j.error = (e as Error).message; console.warn(`[${name}]`, j.error); }
    j.running = false; j.ms = Date.now() - t; const w = ms(); j.next = Date.now() + w; t0 = setTimeout(run, w); t0.unref();
  };
  j.last = kvGet<number>(`job:${name}`);
  t0 = setTimeout(run, delay); t0.unref(); runs.set(name, run);
}
/** Time until a job is due, given when it last finished. */
const due = (name: string, gap: number) => Math.max(0, (kvGet<number>(`job:${name}`) ?? 0) + gap - Date.now());
const isLive = () => [...games.values()].some((g) => g.state === 'in' || (g.state === 'pre' && g.start < Date.now() + 5 * MIN && g.start > Date.now() - 4 * H));

async function scores() {
  const days = new Set<string>([etDay(Date.now())]);
  for (const g of games.values()) if ((g.state === 'in' || g.state === 'pre') && g.start < Date.now() && g.start > Date.now() - 4 * 24 * H) days.add(etDay(g.start));
  const ids = new Set<string>(), done: string[] = [];
  for (const l of L) for (const d of days) {
    if (![...games.values()].some((g) => g.league === l && etDay(g.start) === d)) continue;
    for (const x of await syncScoreboard(l, d.replaceAll('-', ''))) { ids.add(x.id); if (x.state === 'in') await syncLive(x.id).catch(() => {}); if (x.state === 'post' && games.get(x.id)?.stats !== 2) done.push(x.id); }
  }
  const before = games.size; loadGames([...ids]);
  let fresh = false;
  for (const id of done) {
    if (id.startsWith('NBA')) { if (await ingestNbaGame(id)) { await ingestProps(id).catch(() => {}); loadGames([id]); loadPg([id]); loadLines([id]); live.delete(id); fresh = true; } }
    else if (!live.has(id) || Date.now() - live.get(id)!.ts > 20 * MIN) await syncLive(id).catch(() => {});
  }
  if (ids.size) bump(fresh || games.size !== before ? 'all' : 'live');
}
/** NFL closing props are archived separately from the stats. */
async function pendingProps() { for (const l of L) { const s = seasons(l)[0]; const ids = (db.prepare("SELECT id FROM games WHERE league=? AND season=? AND state='post' AND props=0 AND stype IN (2,3,5)").all(l, s) as any[]).map((x) => x.id); if (ids.length) { await backfillProps(l, s); loadLines(ids); } } }

const STADIUM: Record<string, [number, number]> = { BAL: [39.278, -76.623], BUF: [42.774, -78.787], CAR: [35.226, -80.853], CHI: [41.862, -87.617], CIN: [39.095, -84.516], CLE: [41.506, -81.7], DEN: [39.744, -105.02], GB: [44.501, -88.062], JAX: [30.324, -81.637], KC: [39.049, -94.484], MIA: [25.958, -80.239], NE: [42.091, -71.264], NYG: [40.813, -74.074], NYJ: [40.813, -74.074], PHI: [39.901, -75.168], PIT: [40.447, -80.016], SEA: [47.595, -122.332], SF: [37.403, -121.97], TB: [27.976, -82.503], TEN: [36.166, -86.771], WAS: [38.908, -76.864] };
async function weather() {
  const todo = [...games.values()].filter((g) => g.league === 'NFL' && g.state === 'pre' && g.j.roof === 'outdoors' && !g.j.neutral && STADIUM[g.home] && g.start > Date.now() && g.start < Date.now() + 8 * 24 * H);
  for (const g of todo) {
    const [la, lo] = STADIUM[g.home], d = etDay(g.start), t = new Date(g.start).toISOString().slice(0, 13) + ':00';
    const r = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&hourly=temperature_2m,precipitation_probability,wind_speed_10m,wind_gusts_10m&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=UTC&start_date=${d}&end_date=${etDay(g.start + 24 * H)}`, 'Open-Meteo');
    const i = r.hourly.time.indexOf(t); if (i < 0) continue;
    db.prepare('UPDATE games SET j=json_patch(j,?) WHERE id=?').run(JSON.stringify({ wx: { temp: Math.round(r.hourly.temperature_2m[i]), wind: Math.round(r.hourly.wind_speed_10m[i]), gust: Math.round(r.hourly.wind_gusts_10m[i]), rain: r.hourly.precipitation_probability[i] } }), g.id);
  }
  loadGames(todo.map((g) => g.id));
}

async function prices() {
  let n = 0;
  for (const l of L) n += await syncLines(l);
  loadLines([...games.values()].filter((g) => g.state === 'pre' && g.start < Date.now() + 200 * H).map((g) => g.id));
  if (n) bump('live');
  log(`Prices: ${n} changes`);
}
async function injuries() { for (const l of L) await syncInjuries(l); loadPlayers(); bump('live'); }

export async function start() {
  loadAll(); log(`Loaded ${games.size} games`);
  if (process.env.OFFLINE === '1') { loading.ready = true; return; }
  const step = async (s: string, f: () => Promise<unknown>) => { Object.assign(loading, { step: s, done: 0, total: 0 }); try { await f(); } catch (e) { console.warn(`[startup] ${s}:`, (e as Error).message); } };
  const count = (done: number, total: number) => { loading.done = done; loading.total = total; };
  const have = (l: League, s: number) => (db.prepare('SELECT count(*) n FROM games WHERE league=? AND season=? AND stats=2').get(l, s) as any).n as number;
  const [thisNba, ...pastNba] = seasons('NBA');
  const nba = (s: number) => step(`NBA ${s - 1}-${String(s).slice(2)} games`, async () => { const size = games.size, n = have('NBA', s); await backfillNba(s, loading.ready ? loadAll : undefined, count); if (games.size !== size || have('NBA', s) !== n) loadAll(); });
  const rosters = () => !!db.prepare("SELECT 1 FROM players WHERE json_extract(j,'$.roster')=1 LIMIT 1").get();
  loading.active = true;
  loading.ready = rosters() && have('NBA', thisNba) > 0 && have('NFL', seasons('NFL')[0]) > 0 && kvGet('job:Prop prices') != null;
  if (!db.prepare('SELECT 1 FROM teams LIMIT 1').get()) await step('Teams', syncTeams);
  if (!rosters()) { for (const l of L) await step(`${l} rosters`, () => syncRosters(l)); loadAll(); }
  await nba(thisNba);
  if (!seasons('NFL').every((s) => have('NFL', s) && kvGet(`nfl:${s}`) === 2)) { await step('NFL games and official stats', () => syncNfl()); loadAll(); }
  if (!loading.ready) {
    await step('Injuries', async () => { await injuries(); kvSet('job:Injuries', Date.now()); });
    await step("Today's prop prices", async () => { await prices(); kvSet('job:Prop prices', Date.now()); });
    loading.ready = true; bump();
  }
  setInterval(nudge, 15e3).unref();
  every('Scores', () => (isLive() ? 30e3 : 5 * MIN), scores);
  every('Injuries', () => 10 * MIN, injuries, due('Injuries', 10 * MIN));
  every('Prop prices', () => 8 * MIN, prices, due('Prop prices', 4 * MIN));
  every('Rosters and standings', () => 12 * H, async () => { await syncTeams(); for (const l of L) await syncRosters(l); loadTeams(); loadPlayers(); bump('live'); }, due('Rosters and standings', 12 * H));
  every('NFL official stats', () => 4 * H, async () => { await syncNfl([seasons('NFL')[0]]); loadGames(); loadPg(); for (const id of live.keys()) if (id.startsWith('NFL') && games.get(id)?.stats === 2) live.delete(id); bump(); }, due('NFL official stats', 4 * H));
  every('Closing prop lines', () => 3 * H, async () => { await pendingProps(); }, due('Closing prop lines', 3 * H));
  every('Weather', () => 2 * H, weather, due('Weather', 2 * H));
  for (const s of pastNba) await nba(s);
  for (const l of L) for (const s of seasons(l).slice(0, 2)) await step(`${l} ${s} closing prop lines`, () => backfillProps(l, s, count));
  loadLines(); bump(); Object.assign(loading, { active: false, step: '', done: 0, total: 0 });
}
