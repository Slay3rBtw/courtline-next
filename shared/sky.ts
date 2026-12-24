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
