/** Weather at the stadium: a scene for what it is like now, and the hours of the game beside it. */
import { Cloud, CloudFog, CloudHail, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, Droplets, Moon, Navigation, Sun, Thermometer, Umbrella, Warehouse, Wind } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { compass, type Hour, type Sky, windBand } from '../shared/sky.ts';
import { ago, num, pct, settings, useApi } from './lib.ts';
import { Load, Seg } from './ui.tsx';

export interface Wx { venue: string; roof: 'open' | 'indoors' | 'closed' | 'undecided'; tz: string; off: number; now: (Hour & { station: string | null; src: 'station' | 'model' }) | null; hours: Hour[]; src: 'nws' | 'meteo' | 'kept'; at: number | null; other: { temp: number; wind: number; rain: number | null } | null; got: number }
export interface Past { k: string; n: string; g: number; pts: number | null; py: number | null; over: number | null; fg: number | null }

/* Everything is kept in Fahrenheit and miles an hour, and written the way the reader picked. */
const met = () => settings.get().deg === 'c';
export const deg = (f: number | null | undefined, unit = false) => (f == null ? '–' : `${Math.round(met() ? ((f - 32) * 5) / 9 : f)}°${unit ? (met() ? 'C' : 'F') : ''}`.replace('-', '−'));
export const spd = (m: number | null | undefined, unit = true) => (m == null ? '–' : `${Math.round(met() ? m * 1.609 : m)}${unit ? (met() ? ' km/h' : ' mph') : ''}`);
const amt = (i: number | null) => (i == null ? null : i < 0.005 ? null : met() ? `${num(Math.round(i * 254) / 10)} mm` : `${i.toFixed(2)} in`);
export const DegSeg = () => { const s = settings.use(); return <Seg label="Temperature in" v={s.deg ?? 'f'} on={(d) => settings.set((x) => ({ ...x, deg: d }))} o={[['f', '°F'], ['c', '°C']]} />; };
/** A clock at the stadium. `off` is its distance from UTC in seconds. */
export const there = (t: number, off: number, o: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }) => new Intl.DateTimeFormat(undefined, { ...o, timeZone: 'UTC' }).format(t + off * 1000);
const here = (t: number) => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', weekday: 'short' }).format(t);
/** The game's own hour on the stadium's clock. Stadiums an hour apart can sit in different zones on different dates, so the offset comes with the data. */
const hourAt = (t: number, off: number) => there(t, off, { hour: 'numeric' });

export function SkyIcon({ sky, day, s = 24 }: { sky: Sky | null; day: boolean; s?: number }) {
  const I = sky === 'clear' ? (day ? Sun : Moon) : sky === 'part' ? (day ? CloudSun : CloudMoon) : sky === 'fog' ? CloudFog : sky === 'rain' ? CloudRain : sky === 'storm' ? CloudLightning : sky === 'snow' ? CloudSnow : sky === 'ice' ? CloudHail : Cloud;
  return <I className={`ski ${sky ? `k-${sky}` : ''} ${day ? 'dy' : 'nt'}`} size={s} strokeWidth={1.8} aria-hidden />;
}
const tone = (h: Hour | null | undefined) => (h?.sky ? `k-${h.sky} ${h.day ? 'dy' : 'nt'}` : `k-cloud ${h?.day ? 'dy' : 'nt'}`);
/** The sky itself: sun or moon, clouds, and rain or snow that falls with the wind. */
function Scene({ h }: { h: Hour | null }) {
  const k = h?.sky, wet = k === 'rain' || k === 'storm' || k === 'ice', white = k === 'snow', cl = k === 'clear' ? 0 : k === 'part' ? 2 : 4, lean = Math.min(38, (h?.wind ?? 0) * 1.3), heavy = /heavy|storm/i.test(h?.text ?? ''), n = wet ? (heavy ? 46 : 30) : white ? 34 : 0;
  return <span className="scn" aria-hidden>{!h?.day && (k === 'clear' || k === 'part') && <span className="sts">{Array.from({ length: 22 }, (_, i) => <i key={i} style={{ left: `${(i * 37 + 11) % 100}%`, top: `${(i * 23 + 7) % 62}%`, opacity: 0.35 + ((i * 7) % 6) / 10 }} />)}</span>}
    {(k === 'clear' || k === 'part') && <i className="orb" />}{Array.from({ length: cl }, (_, i) => <i key={i} className="cld" style={{ top: `${2 + ((i * 17) % 30)}%`, left: `${[52, 8, 74, 30][i]}%`, transform: `scale(${1.25 - i * 0.14})`, animationDuration: `${Math.max(16, 46 - (h?.wind ?? 0))}s`, animationDelay: `${-i * 9}s` }} />)}
    {n > 0 && <span className={white ? 'flk' : 'drp'} style={{ '--ln': `${lean}deg` } as CSSProperties}>{Array.from({ length: n }, (_, i) => <i key={i} style={{ left: `${((i * 53) % 118) - 4}%`, animationDelay: `${-((i * 0.37) % 3)}s`, animationDuration: `${white ? 5 + (i % 4) : 0.75 + (i % 5) * 0.09}s` }} />)}</span>}</span>;
}
const Arrow = ({ d, s = 15 }: { d: number | null; s?: number }) => (d == null ? null : <Navigation className="arw" size={s} style={{ transform: `rotate(${d + 180 - 45}deg)` }} aria-hidden />);
const windText = (h: Hour) => `${h.dir == null ? '' : `${compass(h.dir)} `}${spd(h.wind)}`;
const ROOF: Record<Wx['roof'], [string, string]> = { open: ['Open air', ''], indoors: ['Indoors', 'The roof covers the field, so this weather stays outside'], closed: ['Roof closed', 'This weather stays outside'], undecided: ['Roof can open', 'The team has not said yet if it will be open'] };

/** The things worth knowing before a bet, said plainly. */
function notes(w: Wx): string[] {
  if (w.roof === 'indoors' || w.roof === 'closed' || !w.hours.length) return []; const H = w.hours, a = H[0], z = H.at(-1)!, mx = (k: 'wind' | 'gust' | 'rain') => Math.max(...H.map((h) => h[k] ?? 0)), o: string[] = [], g = mx('gust'), v = mx('wind'), r = mx('rain');
  if (v >= 15 || g >= 25) o.push(`Wind up to ${spd(v)}${g > v + 4 ? `, with gusts of ${spd(g)}` : ''}. Deep throws and long kicks get harder.`);
  const wet = H.find((h) => ['rain', 'storm', 'snow', 'ice'].includes(h.sky ?? '')); if (wet && r >= 30) o.push(/^Chance/.test(wet.text ?? '') ? `${wet.text}, up to ${r}%.` : `${wet.text} is likely, with up to a ${r}% chance.`);
  if ((a.feels ?? 99) <= 32) o.push(`It feels like ${deg(a.feels)} at kickoff.`); else if ((a.temp ?? 0) >= 85) o.push(`Hot at kickoff, ${deg(a.temp)}.`);
  if (a.temp != null && z.temp != null && Math.abs(z.temp - a.temp) >= 6) o.push(`${z.temp < a.temp ? 'Cools' : 'Warms'} from ${deg(a.temp)} to ${deg(z.temp)} by the end.`);
  return o.length ? o : ['Calm and dry. The weather should not matter much here.'];
}
/** One column for each hour of the game, joined by a line for the temperature. */
function Hours({ w, kick }: { w: Wx; kick: number }) {
  const H = w.hours, t = H.map((h) => h.temp!), lo = Math.min(...t), hi = Math.max(...t), y = (v: number) => (hi === lo ? 22 : 36 - ((v - lo) / (hi - lo)) * 28), n = H.length, x = (i: number) => ((i + 0.5) / n) * 100, now = Math.floor(Date.now() / 3600e3) * 3600e3;
  return <div className="hrs" style={{ '--n': n } as CSSProperties}>{H.map((h, i) => <div key={h.t} className={h.t === now ? 'on' : ''}><span className="hh"><b>{i ? hourAt(h.t, w.off) : 'Kickoff'}</b><small>{i ? `+${i} hr` : there(kick, w.off)}</small></span><SkyIcon sky={h.sky} day={h.day} s={34} /><span className="tx">{h.text ?? ''}</span></div>)}
    <div className="tl"><svg viewBox="0 0 100 44" preserveAspectRatio="none" aria-hidden><polyline points={H.map((_, i) => `${x(i)},${y(t[i])}`).join(' ')} fill="none" stroke="var(--ac)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" /></svg>{H.map((h, i) => <span key={h.t} style={{ left: `${x(i)}%`, top: y(t[i]) }}><i /></span>)}</div>
    {H.map((h) => <div key={`${h.t}b`} className={`bt ${h.t === now ? 'on' : ''}`}><b className="hd">{deg(h.temp)}</b><small>feels {deg(h.feels)}</small>
      <span className="rn" title="Chance of rain or snow"><Umbrella size={13} /><span><i style={{ width: `${h.rain ?? 0}%` }} /></span><b>{h.rain == null ? '–' : `${h.rain}%`}</b></span>{amt(h.amt) && <small>{amt(h.amt)}</small>}
      <span className="wd"><Arrow d={h.dir} /><b>{spd(h.wind)}</b></span><small>{h.gust != null && h.gust > (h.wind ?? 0) + 2 ? `gusts ${spd(h.gust, false)}` : compass(h.dir) ? `from ${compass(h.dir)}` : ''}</small></div>)}</div>;
}
/** What wind and cold have gone with. The row that fits this game is marked. */
export function PastTable({ past, w }: { past: Past[]; w?: Wx | null }) {
  const a = w?.hours[0], fits = new Set(w && w.roof !== 'indoors' && w.roof !== 'closed' && a ? [windBand(a.wind), (a.temp ?? 99) <= 32 ? 'c' : '', w.hours.some((h) => (h.rain ?? 0) >= 60) ? 'wet' : ''] : []);
  if (!past.some((x) => x.g)) return null;
  return <div className="wxp"><div className="tw"><table className="tight"><thead><tr><th>Outdoor games</th><th>Games</th><th>Points</th><th>Went over</th><th>Pass yards a team</th><th>Field goals made</th></tr></thead><tbody>{past.map((x) => <tr key={x.k} className={fits.has(x.k) ? 'me' : ''}><td>{x.n.replace(/(\d+) mph/, (_, v) => spd(Number(v))).replace('10 to', `${spd(10, false)} to`).replace('32°F', deg(32, true))}{fits.has(x.k) && <span className="tag wt">This game</span>}</td><td>{x.g}</td><td><b>{num(x.pts == null ? null : Math.round(x.pts * 10) / 10, 1)}</b></td><td>{pct(x.over)}</td><td>{num(x.py == null ? null : Math.round(x.py))}</td><td>{pct(x.fg)}</td></tr>)}</tbody></table></div>
    <p className="xs dim">Finished games on file with the weather at kickoff, from the official schedule or the nearest airport. The windy and freezing groups are small, and books already know the forecast.</p></div>;
}
const Tile = ({ i, k, v, s }: { i: ReactNode; k: string; v: ReactNode; s?: ReactNode }) => <div>{i}<span><small>{k}</small><b>{v}</b>{s && <small>{s}</small>}</span></div>;
/** The full section on a matchup page. */
export function WeatherCard({ g }: { g: any }) {
  const { d, err } = useApi<{ w: Wx | null; past: Past[] }>(`weather/${g.id}`);
  if (err && !d) return null; if (!d) return <div style={{ marginBottom: 'var(--gap)' }}><Load h={280} /></div>;
  return <WeatherView g={g} w={d.w} past={d.past} />;
}
export function WeatherView({ g, w, past }: { g: any; w: Wx | null; past?: Past[] }) {
  settings.use();
  if (!w || (!w.now && !w.hours.length)) return g.state === 'pre' && g.start - Date.now() > 6 * 864e5 ? <section className="card pad wxn"><CloudSun size={20} /><span><b>Weather</b> <span className="mut">The forecast for {g.venue ?? 'this stadium'} opens about a week before kickoff.</span></span></section> : null;
  const shut = w.roof === 'indoors' || w.roof === 'closed', done = g.state === 'post', h = done ? w.hours[0] : w.now, N = notes(w), agree = w.other && w.hours[0] && Math.abs(w.other.temp - w.hours[0].temp!) <= 5 && Math.abs(w.other.wind - w.hours[0].wind!) <= 6;
  return <section className="card wxc" aria-label="Weather"><div className={`sky ${tone(h)}`}><Scene h={h ?? null} />
      <div className="hdw"><span><b>{done ? 'At kickoff' : 'At the stadium now'}</b><small>{w.venue}</small></span><span className="r"><b>{done ? there(g.start, w.off) : there(Date.now(), w.off)}</b><small>local time</small></span></div>
      {h ? <><div className="bigt"><span className="hd">{deg(h.temp)}</span><span><b>{h.text ?? 'Sky not reported'}</b><small>feels like {deg(h.feels)}</small></span></div>
        <div className="wt4"><Tile i={<Wind size={17} />} k="Wind" v={<><Arrow d={h.dir} s={13} />{windText(h)}</>} s={h.gust != null && h.gust > (h.wind ?? 0) ? `gusts ${spd(h.gust)}` : undefined} /><Tile i={<Droplets size={17} />} k="Humidity" v={h.hum == null ? '–' : `${h.hum}%`} /></div>
        <p className="src2">{done ? 'The hour the game started' : w.now!.src === 'station' ? `Measured at ${there(w.now!.t, w.off)} at ${w.now!.station}` : 'Forecast for this hour. No station nearby has reported.'}</p></> : <p className="src2">No reading from this stadium right now.</p>}</div>
    <div className="wxf"><div className="t"><h2>{done ? 'During the game' : g.state === 'in' ? 'Hour by hour' : 'Expected during the game'}</h2><span className="row wrap" style={{ gap: 10 }}><span className={`rf ${w.roof}`} title={ROOF[w.roof][1] || undefined}>{shut ? <Warehouse size={14} /> : <Thermometer size={14} />}{ROOF[w.roof][0]}</span><DegSeg /></span></div>
      <p className="sm mut kk">{done ? `${there(g.start, w.off, { weekday: 'long', hour: 'numeric', minute: '2-digit' })} at the stadium.` : <>Kickoff is <b className="ink">{there(g.start, w.off, { weekday: 'long', hour: 'numeric', minute: '2-digit' })}</b> at the stadium, {here(g.start)} for you.</>} {ROOF[w.roof][1] && `${ROOF[w.roof][1]}.`}</p>
      {w.hours.length ? <Hours w={w} kick={g.start} /> : <p className="pad mut">The hourly forecast opens about six days before kickoff.</p>}
      {N.length > 0 && <ul className="wn">{N.map((x) => <li key={x}>{x}</li>)}</ul>}
      {w.hours.length > 0 && <p className="xs dim ft2">{w.src === 'nws' ? `National Weather Service forecast${w.at ? `, issued ${ago(w.at)}` : ''}.` : w.src === 'kept' ? 'The last forecast before the game.' : 'From Open-Meteo.'}{w.other && ` A second forecast, Open-Meteo, ${agree ? 'agrees' : 'sees it differently'}: ${deg(w.other.temp)}, wind ${spd(w.other.wind)}${w.other.rain != null ? `, ${w.other.rain}% rain` : ''} at kickoff.`}</p>}</div>
    {!shut && past && <PastTable past={past} w={w} />}</section>;
}
/** The small form for game cards. */
export function WxChip({ w }: { w: any }) { settings.use(); return w?.temp == null ? null : <span className="wxs">{w.sky && <SkyIcon sky={w.sky} day={!!w.day} s={15} />}{deg(w.temp)}<span><Wind size={13} />{spd(w.wind)}</span>{w.rain >= 15 && <span><Umbrella size={12} />{w.rain}%</span>}</span>; }
export { Scene, tone, Arrow, windText, ROOF };
