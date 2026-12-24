/** Kinds of weather, shared by the server that reads them and the pages that draw them. */
export type Sky = 'clear' | 'part' | 'cloud' | 'fog' | 'rain' | 'storm' | 'snow' | 'ice';
/** One hour, or one reading. Fahrenheit, miles an hour and inches. `dir` is where the wind comes from, in degrees. */
export interface Hour { t: number; temp: number | null; feels: number | null; hum: number | null; rain: number | null; amt: number | null; wind: number | null; gust: number | null; dir: number | null; day: boolean; sky: Sky | null; text: string | null }
const WMO: Record<number, [Sky, string]> = { 2: ['part', 'Partly cloudy'], 3: ['cloud', 'Cloudy'], 45: ['fog', 'Fog'], 48: ['fog', 'Freezing fog'], 51: ['rain', 'Light drizzle'], 53: ['rain', 'Drizzle'], 55: ['rain', 'Heavy drizzle'], 56: ['ice', 'Freezing drizzle'], 57: ['ice', 'Freezing drizzle'], 61: ['rain', 'Light rain'], 63: ['rain', 'Rain'], 65: ['rain', 'Heavy rain'], 66: ['ice', 'Freezing rain'], 67: ['ice', 'Freezing rain'], 71: ['snow', 'Light snow'], 73: ['snow', 'Snow'], 75: ['snow', 'Heavy snow'], 77: ['snow', 'Snow grains'], 80: ['rain', 'Light showers'], 81: ['rain', 'Showers'], 82: ['rain', 'Heavy showers'], 85: ['snow', 'Snow showers'], 86: ['snow', 'Heavy snow showers'], 95: ['storm', 'Thunderstorms'], 96: ['storm', 'Thunderstorms with hail'], 99: ['storm', 'Thunderstorms with hail'] };
/** The weather codes that forecasting services share. */
export function fromWmo(c: number | null, day: boolean): { sky: Sky | null; text: string | null } { if (c == null) return { sky: null, text: null }; if (c === 0) return { sky: 'clear', text: day ? 'Sunny' : 'Clear' }; if (c === 1) return { sky: 'part', text: day ? 'Mostly sunny' : 'Mostly clear' }; const x = WMO[c]; return x ? { sky: x[0], text: x[1] } : { sky: null, text: null }; }
const PTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const compass = (d: number | null) => (d == null ? '' : PTS[Math.round((((d % 360) + 360) % 360) / 45) % 8]);
/** What the wind row of the history table applies to this game. */
export const windBand = (w: number | null) => (w == null ? null : w < 10 ? 'w0' : w < 15 ? 'w1' : 'w2');

/** The weather one game was played in. `open` is false under a roof, where wind and temperature do not count. */
export interface Played { open: boolean; temp: number | null; wind: number | null; /** 1 for rain, 2 for snow, 0 for dry, null when nobody measured it. */ wet: 0 | 1 | 2 | null }
/** Kinds of weather a player's games are sorted into. A game can be in more than one. */
export const KINDS: { k: string; is: (w: Played) => boolean }[] = [
  { k: 'in', is: (w) => !w.open }, { k: 'out', is: (w) => w.open }, ...[['w0', 0, 10], ['w1', 10, 15], ['w2', 15, 999]].map(([k, a, b]) => ({ k: String(k), is: (w: Played) => w.open && w.wind != null && w.wind >= Number(a) && w.wind < Number(b) })),
  ...[['t0', -99, 33], ['t1', 33, 50], ['t2', 50, 70], ['t3', 70, 199]].map(([k, a, b]) => ({ k: String(k), is: (w: Played) => w.open && w.temp != null && w.temp >= Number(a) && w.temp < Number(b) })),
  { k: 'dry', is: (w) => w.open && w.wet === 0 }, { k: 'wet', is: (w) => w.open && !!w.wet },
];
/** How far apart two games are in weather: 1 is five miles an hour of wind or twelve degrees, and one wet game against a dry one adds a half. Null when they can't be compared. */
export const apartBy = (a: Played, b: Played): number | null => (a.open !== b.open ? null : !a.open ? 0 : a.temp == null || a.wind == null || b.temp == null || b.wind == null ? null : Math.max(Math.abs(a.wind - b.wind) / 5, Math.abs(a.temp - b.temp) / 12) + (a.wet != null && b.wet != null && !a.wet !== !b.wet ? 0.5 : 0));
