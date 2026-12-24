/**
 * Weather at the stadium: what it is now, and hour by hour through the game.
 * In the United States both come from the National Weather Service: "now" is a reading from the nearest airport station and the
 * hours are its official forecast. Open-Meteo is the second opinion there, and the only source abroad and for games already played.
 */
import { fromWmo, type Hour, type Sky } from '../shared/sky.ts';
import { getJson, getText, pool } from './http.ts';
import { byGame, byPlayer, cached, games, players, type Game } from './store.ts';

/** Where the ball is played, not where the home team lives, so games abroad and at borrowed stadiums get their own weather. */
const PLACE: Record<string, [number, number, 'sky'?]> = {
  // Older names in the schedule file.
  'New Era Field': [42.774, -78.787], 'FirstEnergy Stadium': [41.506, -81.7], 'TIAA Bank Stadium': [30.324, -81.637], FedExField: [38.908, -76.864],
  'Acrisure Stadium': [40.447, -80.016], 'Allegiant Stadium': [36.091, -115.183], 'AT&T Stadium': [32.748, -97.093], 'Bank of America Stadium': [35.226, -80.853], 'Caesars Superdome': [29.951, -90.081], 'Empower Field at Mile High': [39.744, -105.02], 'EverBank Stadium': [30.324, -81.637], 'Ford Field': [42.34, -83.046], 'GEHA Field at Arrowhead Stadium': [39.049, -94.484], 'Gillette Stadium': [42.091, -71.264], 'Hard Rock Stadium': [25.958, -80.239], 'Highmark Stadium': [42.774, -78.787], 'Huntington Bank Field': [41.506, -81.7], 'Lambeau Field': [44.501, -88.062], "Levi's Stadium": [37.403, -121.97], 'Lincoln Financial Field': [39.901, -75.168], 'Lucas Oil Stadium': [39.76, -86.164], 'Lumen Field': [47.595, -122.332], 'M&T Bank Stadium': [39.278, -76.623], 'Mercedes-Benz Stadium': [33.755, -84.401], 'MetLife Stadium': [40.813, -74.074], 'Nissan Stadium': [36.166, -86.771], 'Northwest Stadium': [38.908, -76.864], 'Paycor Stadium': [39.095, -84.516], 'Raymond James Stadium': [27.976, -82.503], 'Reliant Stadium': [29.685, -95.411], 'NRG Stadium': [29.685, -95.411], 'SoFi Stadium': [33.953, -118.339], 'Soldier Field': [41.862, -87.617], 'State Farm Stadium': [33.528, -112.263], 'U.S. Bank Stadium': [44.974, -93.258],
  'Tottenham Hotspur Stadium': [51.604, -0.066], 'Wembley Stadium': [51.556, -0.28], 'Estadio Banorte': [19.303, -99.15], Bernabeu: [40.453, -3.688], 'FC Bayern Munich Stadium': [48.219, 11.625, 'sky'], 'Melbourne Cricket Ground': [-37.82, 144.983, 'sky'], 'Stade de France': [48.924, 2.36, 'sky'], 'Maracana Stadium': [-22.912, -43.23],
};
export type Roof = 'open' | 'indoors' | 'closed' | 'undecided';
/** `sky` marks stadiums without a roof over the field that the schedule file calls a dome. */
export const roofOf = (g: Game): Roof => { const r = g.j.roof, p = PLACE[g.j.venue ?? '']; return p?.[2] || r === 'outdoors' || r === 'open' ? 'open' : r === 'dome' ? 'indoors' : r === 'closed' ? 'closed' : 'undecided'; };
const MIN = 60e3, H = 3600e3, r0 = Math.round, F = (c: number) => (c * 9) / 5 + 32, MPH = 0.621371;

const box = new Map<string, { t: number; v: Promise<any> }>();
/** Keeps an answer for a while. A failed one is forgotten at once, and the last good one is used if there is any. */
function keep<T>(k: string, ms: number, fn: () => Promise<T>): Promise<T> {
  const o = box.get(k); if (o && Date.now() - o.t < ms) return o.v;
  const v = fn().catch((e) => { if (o) { box.set(k, { t: Date.now() - ms + 2 * MIN, v: o.v }); return o.v; } box.delete(k); throw e; }); box.set(k, { t: Date.now(), v }); if (box.size > 400) box.delete(box.keys().next().value!); return v;
}
const day = (t: number) => new Date(t).toISOString().slice(0, 10), OM = 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,is_day';
interface Meteo { off: number; tz: string; now: Hour; hours: Hour[] }
/** The free service limits calls by address, which hosts share. After a refusal it is left alone for a while and the site works without it. */
let rest = 0;
const meteo = (la: number, lo: number, from: number, to: number): Promise<Meteo> => Date.now() < rest ? Promise.reject(new Error('Open-Meteo: resting')) : keep(`om:${la}:${lo}:${day(from)}`, H, async () => {
  const r = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&current=${OM}&hourly=${OM},precipitation_probability&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timeformat=unixtime&timezone=auto&start_date=${day(from - 24 * H)}&end_date=${day(Math.min(to + 24 * H, Date.now() + 15 * 24 * H))}`, 'Open-Meteo', { tries: 1, timeout: 9000 }).catch((e) => { rest = Date.now() + 20 * MIN; throw e; });
  const hour = (x: any, i: number | null): Hour => { const g = (k: string) => (i == null ? x[k] : x[k]?.[i]) ?? null; return { t: g('time') * 1000, temp: g('temperature_2m'), feels: g('apparent_temperature'), hum: g('relative_humidity_2m'), rain: g('precipitation_probability'), amt: g('precipitation'), wind: g('wind_speed_10m'), gust: g('wind_gusts_10m'), dir: g('wind_direction_10m'), day: !!g('is_day'), ...fromWmo(g('weather_code'), !!g('is_day')) }; };
  return { off: r.utc_offset_seconds, tz: r.timezone, now: hour(r.current, null), hours: r.hourly.time.map((_: any, i: number) => hour(r.hourly, i)).filter((h: Hour) => h.temp != null) };
});

/* ---------- National Weather Service ---------- */
const NWS = 'https://api.weather.gov', get = (u: string) => getJson(u, 'National Weather Service', { tries: 2, timeout: 12000 });
const point = (la: number, lo: number) => keep(`pt:${la}:${lo}`, 7 * 24 * H, async () => { const p = (await get(`${NWS}/points/${la},${lo}`)).properties, s = await get(p.observationStations); return { grid: p.forecastGridData as string, tz: p.timeZone as string, st: (s.features as any[]).slice(0, 4).map((x) => ({ id: x.properties.stationIdentifier as string, name: String(x.properties.name).split(', ').at(-1)! })) }; });
const val = (x: any): number | null => (typeof x?.value === 'number' ? x.value : null), up = (x: number | null, f: (v: number) => number) => (x == null ? null : f(x));
const SKYW: Record<string, [Sky, string]> = { thunderstorms: ['storm', 'Thunderstorms'], snow: ['snow', 'Snow'], snow_showers: ['snow', 'Snow showers'], blowing_snow: ['snow', 'Blowing snow'], freezing_rain: ['ice', 'Freezing rain'], freezing_drizzle: ['ice', 'Freezing drizzle'], sleet: ['ice', 'Sleet'], ice_pellets: ['ice', 'Sleet'], rain: ['rain', 'Rain'], rain_showers: ['rain', 'Rain showers'], drizzle: ['rain', 'Drizzle'], fog: ['fog', 'Fog'], fog_mist: ['fog', 'Mist'], haze: ['fog', 'Haze'], smoke: ['fog', 'Smoke'] };
const ORDER = Object.keys(SKYW), byCloud = (c: number | null, sun: boolean): { sky: Sky; text: string } | null => (c == null ? null : c < 13 ? { sky: 'clear', text: sun ? 'Sunny' : 'Clear' } : c < 38 ? { sky: 'part', text: sun ? 'Mostly sunny' : 'Mostly clear' } : c < 63 ? { sky: 'part', text: 'Partly cloudy' } : c < 88 ? { sky: 'cloud', text: 'Mostly cloudy' } : { sky: 'cloud', text: 'Cloudy' });
/** Rain or snow comes first, then fog, then how much of the sky is covered. A slight chance of rain shows as the sky, with the chance beside it. */
export function nwsSky(w: any[] | null | undefined, cloud: number | null, sun: boolean): { sky: Sky; text: string } | null {
  const a = (w ?? []).filter((x) => x?.weather && SKYW[x.weather]).sort((x, y) => ORDER.indexOf(x.weather) - ORDER.indexOf(y.weather))[0]; if (!a) return byCloud(cloud, sun);
  const c = String(a.coverage ?? ''); if (/^(slight|isolated)/.test(c)) return byCloud(cloud, sun);
  const [sky, text] = SKYW[a.weather], i = /light/.test(a.intensity ?? '') ? 'Light ' : a.intensity === 'heavy' ? 'Heavy ' : '', t = i && sky !== 'storm' ? i + text.toLowerCase() : text; return { sky, text: /^(chance|scattered)/.test(c) ? `Chance of ${t.toLowerCase()}` : t };
}
const COVER: Record<string, number> = { CLR: 0, SKC: 0, FEW: 19, SCT: 44, BKN: 75, OVC: 100, VV: 100 };
const CODES: [RegExp, Sky, string][] = [[/TS/, 'storm', 'Thunderstorms'], [/FZRA/, 'ice', 'Freezing rain'], [/FZDZ/, 'ice', 'Freezing drizzle'], [/PL/, 'ice', 'Sleet'], [/BLSN/, 'snow', 'Blowing snow'], [/SHSN/, 'snow', 'Snow showers'], [/SN|SG/, 'snow', 'Snow'], [/SHRA/, 'rain', 'Rain showers'], [/RA/, 'rain', 'Rain'], [/DZ/, 'rain', 'Drizzle'], [/FG/, 'fog', 'Fog'], [/BR/, 'fog', 'Mist'], [/HZ/, 'fog', 'Haze'], [/FU/, 'fog', 'Smoke']];
/** What an airport report such as "-SN BR" says. Weather that is only in the vicinity is left out. */
export function metarSky(wx: string | null | undefined, cover: string | null | undefined, sun: boolean): { sky: Sky; text: string } | null {
  const a = (wx ?? '').split(' ').filter((x) => x && !x.startsWith('VC'));
  for (const [re, sky, text] of CODES) { const x = a.find((y) => re.test(y)); if (x) { const i = sky === 'fog' || sky === 'storm' ? '' : x[0] === '-' ? 'Light ' : x[0] === '+' ? 'Heavy ' : ''; return { sky, text: i ? i + text.toLowerCase() : text }; } }
  return byCloud(cover === 'CAVOK' ? 0 : COVER[cover ?? ''] ?? null, sun);
}
/** The weather codes, sky cover and gust in the text of an airport report, for when a service passes the text on but leaves its own fields empty. */
export function rawReport(raw: string | null | undefined): { wx: string; cover: string | null; gust: number | null } | null {
  const a = (raw ?? '').split(' RMK')[0].split(' ').filter(Boolean); if (a.length < 4) return null;
  const c = a.map((x) => /^(CLR|SKC|FEW|SCT|BKN|OVC|VV)/.exec(x)?.[1]).filter((x): x is string => !!x).sort((x, y) => COVER[y] - COVER[x])[0] ?? null, g = a.map((x) => /^(?:\d{3}|VRB)\d{2,3}G(\d{2,3})KT$/.exec(x)?.[1]).find(Boolean);
  return { wx: a.filter((x) => /^(\+|-|VC)?(TS|SH|FZ|BL|MI|BC|DR)?(RA|SN|DZ|SG|PL|GR|GS|UP|FG|BR|HZ|FU)*$/.test(x) && !/^[+-]?$/.test(x)).join(' '), cover: c, gust: g ? Number(g) : null };
}
/** What the air feels like, by the weather service's own wind chill and heat index formulas. In between, it is the temperature. */
export function feelsLike(t: number, wind: number, hum: number | null): number {
  if (t <= 50 && wind > 3) return 35.74 + 0.6215 * t - 35.75 * wind ** 0.16 + 0.4275 * t * wind ** 0.16;
  if (t >= 80 && hum != null && hum >= 40) return -42.379 + 2.04901523 * t + 10.14333127 * hum - 0.22475541 * t * hum - 0.00683783 * t * t - 0.05481717 * hum * hum + 0.00122874 * t * t * hum + 0.00085282 * t * hum * hum - 0.00000199 * t * t * hum * hum;
  return t;
}
const OLD = 95 * MIN, KN = 1.15078, damp = (t: number, d: number) => 100 * Math.exp((17.625 * d) / (243.04 + d) - (17.625 * t) / (243.04 + t));
/** The newest report of the nearest airport, straight from the aviation weather service. The general service gets the same reports later, so it only fills in. */
const observed = (la: number, lo: number, sun: boolean) => keep(`ob:${la}:${lo}`, 6 * MIN, async () => {
  const st = (await point(la, lo)).st, ids = st.map((s) => s.id).filter((x) => /^[A-Z]{4}$/.test(x)), R: any[] = ids.length ? await getJson(`https://aviationweather.gov/api/data/metar?ids=${ids.join(',')}&format=json`, 'Aviation Weather', { tries: 2, timeout: 12000 }).catch(() => []) : [];
  for (const s of st) {
    const m = Array.isArray(R) ? R.find((x) => x.icaoId === s.id) : null, t = (m?.obsTime ?? 0) * 1000; if (m?.temp == null || m.wspd == null || Date.now() - t > OLD) continue;
    const temp = F(m.temp), wind = m.wspd * KN, hum = m.dewp == null ? null : damp(m.temp, m.dewp), sk = metarSky(m.wxString, m.cover, sun);
    return { station: s.name, h: { t, temp, feels: feelsLike(temp, wind, hum), hum, rain: null, amt: null, wind, gust: m.wgst == null ? null : m.wgst * KN, dir: typeof m.wdir === 'number' && m.wspd > 0 ? m.wdir : null, day: sun, sky: sk?.sky ?? null, text: sk?.text ?? null } as Hour };
  }
  for (const s of st) {
    const f = ((await get(`${NWS}/stations/${s.id}/observations?limit=6`).catch(() => null))?.features ?? []) as any[], p = f.map((x) => x.properties).find((x) => val(x?.temperature) != null && val(x?.windSpeed) != null && Date.now() - Date.parse(x.timestamp) < OLD); if (!p) continue;
    const c = val(p.temperature)!, wind = val(p.windSpeed)! * MPH, hum = val(p.relativeHumidity), cl = p.cloudLayers?.length ? Math.max(...p.cloudLayers.map((x: any) => COVER[x.amount] ?? 0)) : null, raw = rawReport(p.rawMessage), sk = raw ? metarSky(raw.wx, raw.cover, sun) : nwsSky(p.presentWeather, cl, sun);
    return { station: s.name, h: { t: Date.parse(p.timestamp), temp: F(c), feels: feelsLike(F(c), wind, hum), hum, rain: null, amt: null, wind, gust: raw?.gust != null ? raw.gust * KN : up(val(p.windGust), (v) => v * MPH), dir: val(p.windDirection), day: sun, sky: sk?.sky ?? null, text: sk?.text ?? null } as Hour };
  }
  return null;
});
/** Spreads values like "from this time, for three hours" over single hours. */
export function hourly(p: any): Map<number, any> { const m = new Map<number, any>(); for (const x of p?.values ?? []) { const [a, d] = String(x.validTime).split('/'), q = /P(?:(\d+)D)?(?:T(?:(\d+)H)?)?/.exec(d), n = Number(q?.[1] ?? 0) * 24 + Number(q?.[2] ?? 0) || 1, t = Date.parse(a); for (let i = 0; i < n; i++) m.set(t + i * H, { v: x.value, n }); } return m; }
const official = (la: number, lo: number) => keep(`fc:${la}:${lo}`, 20 * MIN, async () => {
  const p = (await get((await point(la, lo)).grid)).properties, K = Object.fromEntries(['temperature', 'apparentTemperature', 'relativeHumidity', 'probabilityOfPrecipitation', 'quantitativePrecipitation', 'windSpeed', 'windGust', 'windDirection', 'skyCover', 'weather'].map((k) => [k, hourly(p[k])])), v = (k: string, t: number): number | null => K[k].get(t)?.v ?? null;
  return { at: Date.parse(p.updateTime), hours: (sun: (t: number) => boolean) => [...K.temperature.keys()].map((t): Hour => { const s = sun(t), sk = nwsSky(K.weather.get(t)?.v, v('skyCover', t), s), q = K.quantitativePrecipitation.get(t); return { t, temp: up(v('temperature', t), F), feels: up(v('apparentTemperature', t), F), hum: v('relativeHumidity', t), rain: v('probabilityOfPrecipitation', t), amt: q?.v == null ? null : q.v / q.n / 25.4, wind: up(v('windSpeed', t), (x) => x * MPH), gust: up(v('windGust', t), (x) => x * MPH), dir: v('windDirection', t), day: s, sky: sk?.sky ?? null, text: sk?.text ?? null }; }) };
});

/** Rounded the way people read weather. Rain amounts keep two decimals of an inch. */
const tidy = (h: Hour): Hour => { const o: any = { ...h }; for (const k of ['temp', 'feels', 'hum', 'rain', 'wind', 'gust', 'dir']) if (o[k] != null) o[k] = r0(o[k]); if (o.amt != null) o.amt = r0(o.amt * 100) / 100; if (o.gust != null && o.wind != null && o.gust < o.wind) o.gust = o.wind; return o; };
const LEN = 4;
/** Whether the sun is up, from its height over the horizon. Good to a few minutes, which is all an icon needs. */
export function sunUp(t: number, la: number, lo: number): boolean {
  const R = Math.PI / 180, n = t / 86400e3 - 10957.5, g = (357.528 + 0.9856003 * n) * R, e = (280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R, ob = 23.439 * R, ra = Math.atan2(Math.cos(ob) * Math.sin(e), Math.cos(e)), dec = Math.asin(Math.sin(ob) * Math.sin(e)), ha = ((18.697374558 + 24.06570982441908 * n) * 15 + lo) * R - ra;
  return Math.sin(la * R) * Math.sin(dec) + Math.cos(la * R) * Math.cos(dec) * Math.cos(ha) > Math.sin(-0.833 * R);
}
/** Seconds between a place's clock and UTC. */
export const offset = (tz: string, now: number) => { const t = Math.floor(now / MIN) * MIN, p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(t).map((x) => [x.type, Number(x.value)])); return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - t) / MIN) * 60; };
export interface Weather { venue: string; roof: Roof; tz: string; off: number; now: (Hour & { station: string | null; src: 'station' | 'model' }) | null; hours: Hour[]; src: 'nws' | 'meteo' | 'kept'; at: number | null; other: { temp: number; wind: number; rain: number | null } | null; got: number }
/** The weather for one game, or null when the stadium is unknown, the game is too far away, or no source answers. */
export async function weatherFor(g: Game): Promise<Weather | null> {
  const p = PLACE[g.j.venue ?? '']; if (g.league !== 'NFL' || !p) return null;
  const [la, lo] = p, now = Date.now(), k0 = Math.floor(g.start / H) * H, end = k0 + LEN * H, past = g.state === 'post'; if (g.start - now > 14 * 24 * H || now - g.start > 60 * 24 * H) return null;
  const us = lo < -60 && la > 24.5, sun = (t: number) => sunUp(t + H / 2, la, lo), m = await meteo(la, lo, Math.min(now, k0), end).catch(() => null);
  const [o, f, pt] = us ? await Promise.all([past ? null : observed(la, lo, sunUp(now, la, lo)).catch(() => null), past ? null : official(la, lo).catch(() => null), point(la, lo).catch(() => null)]) : [null, null, null];
  // The official forecast drops hours once they are over, so during a game those come from the last forecast that had them.
  const old = new Map<number, Hour>((g.j.wxh ?? []).map((h: Hour) => [h.t, h])), A = new Map((f?.hours(sun) ?? []).map((h) => [h.t, h])), B = new Map((m?.hours ?? []).map((h) => [h.t, h])), T = Array.from({ length: LEN }, (_, i) => k0 + i * H), ok = (h?: Hour) => h?.temp != null && h.wind != null, full = (x: Map<number, Hour>) => T.every((t) => ok(x.get(t)) || ok(old.get(t))) && T.some((t) => ok(x.get(t))), nws = full(A), src = nws ? 'nws' : full(B) ? 'meteo' : 'kept', use = src === 'nws' ? A : B, hours = T.map((t) => (ok(use.get(t)) ? use.get(t)! : old.get(t))).filter((h): h is Hour => !!h).map(tidy), tz = pt?.tz ?? m?.tz ?? 'UTC', b = B.get(k0);
  // Some stations leave out the sky, and some are silent. Then this hour of the forecast fills in, and says so.
  const cur = A.get(Math.floor(now / H) * H) ?? m?.now ?? null; if (!hours.length && !o && !cur) return null;
  return { venue: g.j.venue, roof: roofOf(g), tz, off: offset(tz, now), now: past ? null : o ? { ...tidy(o.h), station: o.station, src: 'station', ...(o.h.sky ? {} : { sky: cur?.sky ?? null, text: cur?.text ?? null }) } : cur ? { ...tidy(cur), t: now, station: null, src: 'model' } : null, hours, src, at: nws ? f!.at : null, other: nws && ok(b) ? { temp: r0(b!.temp!), wind: r0(b!.wind!), rain: b!.rain } : null, got: now };
}
/** The short form kept with the game, for cards and notes. Only where the weather reaches the field. */
export const brief = (w: Weather) => { const h = w.hours[0]; return w.roof === 'open' && h?.temp != null ? { temp: h.temp, wind: h.wind, gust: h.gust, rain: h.rain, dir: h.dir, sky: h.sky, text: h.text, day: h.day ? 1 : 0 } : null; };

/* ---------- finished games ---------- */
/** What an airport near the stadium measured at a finished game. `wet` is rain or snow at any point of it. */
export interface Met { t: number; w: number; g: number | null; wet: 0 | 1 | 2; s: string }
export interface Obs { t: number; temp: number | null; wind: number | null; gust: number | null; wx: string; in: number }
/** The report closest to kickoff, and whether it rained (1) or snowed (2) in the three and a half hours after it. Two reports or a measurable amount are needed, so a passing sprinkle is not a wet game. */
export function atKick(a: Obs[], start: number): Omit<Met, 's'> | null {
  const k = a.filter((o) => o.temp != null && o.wind != null && Math.abs(o.t - start) <= 75 * MIN).sort((x, y) => Math.abs(x.t - start) - Math.abs(y.t - start))[0]; if (!k) return null;
  const d = a.filter((o) => o.t >= start - 10 * MIN && o.t <= start + 3.5 * H), snow = d.filter((o) => /SN|SG|PL/.test(o.wx)).length, rain = d.filter((o) => /RA|DZ|TS/.test(o.wx) && !/^VC\S*$/.test(o.wx)).length, sum = d.reduce((q, o) => q + o.in, 0);
  return { t: r0(k.temp!), w: r0(k.wind!), g: k.gust == null ? null : r0(k.gust), wet: snow >= 2 ? 2 : rain >= 2 || (rain && sum >= 0.02) ? 1 : 0 };
}
const IEM = 'https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py', part = (t: number, n: 1 | 2) => { const d = new Date(t); return `&year${n}=${d.getUTCFullYear()}&month${n}=${d.getUTCMonth() + 1}&day${n}=${d.getUTCDate()}`; };
/** Reads archived airport reports for finished open-air games that have none yet: once for older seasons, then only the newest games. Returns what to store. */
export async function archive(s: number): Promise<{ id: string; met: Met | null }[]> {
  const todo = [...games.values()].filter((g) => g.league === 'NFL' && g.season === s && g.state === 'post' && !g.j.met && !g.j.nomet && Date.now() - g.start > 5 * H && roofOf(g) === 'open' && (PLACE[g.j.venue ?? '']?.[1] ?? 0) < -60 && PLACE[g.j.venue!][0] > 24.5), at = new Map<string, string[]>(); if (!todo.length) return [];
  for (const g of todo) if (!at.has(g.j.venue)) { const [la, lo] = PLACE[g.j.venue]; at.set(g.j.venue, (await point(la, lo).catch(() => null))?.st.map((x) => x.id).filter((x) => /^K[A-Z]{3}$/.test(x)).slice(0, 2).map((x) => x.slice(1)) ?? []); }
  const by = new Map<string, Obs[]>(), T = todo.map((g) => g.start), names = [...new Set([...at.values()].flat())], num = (x: string) => (x === '' || x == null ? null : Number(x));
  for (let i = 0; i < names.length; i += 12) {
    const text = await (await getText(`${IEM}?${names.slice(i, i + 12).map((x) => `station=${x}`).join('&')}&data=tmpf&data=sknt&data=gust&data=wxcodes&data=p01i${part(Math.min(...T) - 2 * H, 1)}${part(Math.max(...T) + 28 * H, 2)}&tz=Etc/UTC&format=onlycomma&latlon=no&missing=empty&trace=0.0001&report_type=3`, 'Airport archive', { tries: 2, timeout: 90000 })).text();
    for (const l of text.split('\n').slice(1)) { const [st, when, t, w, g, wx, p] = l.split(','); if (!when) continue; const kn = num(w), gu = num(g); (by.get(st) ?? by.set(st, []).get(st)!).push({ t: Date.parse(`${when.replace(' ', 'T')}Z`), temp: num(t), wind: kn == null ? null : kn * KN, gust: gu == null ? null : gu * KN, wx: wx ?? '', in: num(p) ?? 0 }); }
  }
  // A game no airport can speak for is asked about for three days, then left alone.
  return todo.flatMap((g): { id: string; met: Met | null }[] => { const st = at.get(g.j.venue) ?? []; for (const s of st) { const m = atKick(by.get(s) ?? [], g.start); if (m) return [{ id: g.id, met: { ...m, s } }]; } return st.some((s) => by.get(s)?.length) && Date.now() - g.start > 72 * H ? [{ id: g.id, met: null }] : []; });
}
/** Temperature and wind of a finished game: the official schedule first, the airport where that has nothing. */
export const kicked = (g: Game): { temp: number | null; wind: number | null; wet: 0 | 1 | 2 | null } => { const m = g.j.met as Met | undefined; return { temp: g.j.temp ?? m?.t ?? null, wind: g.j.wind ?? m?.w ?? null, wet: m?.wet ?? null }; };
/** What wind and cold have gone with in the games on file: outdoor finals with a kickoff reading in the official schedule file. */
export const weatherPast = () => cached('wx:past', () => {
  const a = [...games.values()].filter((g) => g.league === 'NFL' && g.state === 'post' && g.stats === 2 && g.stype !== 1 && kicked(g).temp != null && kicked(g).wind != null && g.hs != null && roofOf(g) === 'open').map((g) => { let py = 0, fm = 0, fa = 0; for (const x of byGame.get(g.id) ?? []) { py += x.s.passYds ?? 0; fm += x.s.fgm ?? 0; fa += x.s.fga ?? 0; } const tot = g.odds?.close?.total ?? null, pts = g.hs! + g.as!; const k = kicked(g); return { w: k.wind!, t: k.temp!, wet: k.wet, pts, py: py / 2, fm, fa, ou: tot == null || pts === tot ? null : pts > tot ? 1 : 0 }; });
  const row = (k: string, n: string, b: typeof a) => { const ou = b.filter((x) => x.ou != null), av = (f: (x: (typeof a)[number]) => number) => (b.length ? b.reduce((q, x) => q + f(x), 0) / b.length : null), fa = b.reduce((q, x) => q + x.fa, 0); return { k, n, g: b.length, pts: av((x) => x.pts), py: av((x) => x.py), over: ou.length ? ou.reduce((q, x) => q + x.ou!, 0) / ou.length : null, fg: fa ? b.reduce((q, x) => q + x.fm, 0) / fa : null }; };
  return [row('w0', 'Wind under 10 mph', a.filter((x) => x.w < 10)), row('w1', 'Wind 10 to 14 mph', a.filter((x) => x.w >= 10 && x.w < 15)), row('w2', 'Wind 15 mph or more', a.filter((x) => x.w >= 15)), row('c', 'Freezing, 32°F or colder', a.filter((x) => x.t <= 32)), row('wet', 'Rain or snow', a.filter((x) => x.wet)), row('all', 'All outdoor games', a)];
});

/** Every game of the coming week with its weather, soonest first. */
export async function weatherWeek(): Promise<{ g: Game; w: Weather | null }[]> { const a = [...games.values()].filter((g) => g.league === 'NFL' && (g.state === 'in' || (g.state === 'pre' && g.start > Date.now() - 3 * H && g.start < Date.now() + 8 * 24 * H))).sort((x, y) => x.start - y.start), w = await pool(a, 4, weatherFor); return a.map((g, i) => ({ g, w: w[i] })); }
/** A player's next game with its weather, and the weather of every finished game in it: [open air, temperature, wind, 1 for rain or 2 for snow]. */
export async function playerWeather(id: string) {
  const p = players.get(id); if (p?.league !== 'NFL') return null;
  const g = [...games.values()].filter((x) => x.league === 'NFL' && (x.state === 'pre' || x.state === 'in') && (x.home === p.team || x.away === p.team)).sort((a, b) => a.start - b.start)[0] ?? null, log: Record<string, [number, number | null, number | null, number | null]> = {};
  for (const x of byPlayer.get(id) ?? []) { if (x.g.state !== 'post') continue; const r = roofOf(x.g); const k = kicked(x.g); if (r !== 'undecided') log[x.g.id] = r === 'open' ? [1, k.temp, k.wind, k.wet] : [0, null, null, null]; }
  return { g, w: g ? await weatherFor(g) : null, log };
}
