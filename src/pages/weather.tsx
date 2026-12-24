/** Every NFL game of the week with its weather at kickoff, and what weather has gone with before. */
import { Umbrella, Wind } from 'lucide-react';
import { team, useApi, useQuery, when } from '../lib.ts';
import { A, Chip, Empty, Fail, gLink, Load, Logo } from '../ui.tsx';
import { Arrow, DegSeg, deg, type Past, PastTable, ROOF, Scene, SkyIcon, spd, there, tone, type Wx } from '../weather.tsx';

const F: [string, string, (w: Wx) => boolean][] = [['', 'All games', () => true], ['open', 'Open air', (w) => w.roof === 'open'], ['wind', 'Windy', (w) => w.hours.some((h) => (h.wind ?? 0) >= 15 || (h.gust ?? 0) >= 25)], ['wet', 'Rain or snow', (w) => w.hours.some((h) => (h.rain ?? 0) >= 40)], ['cold', 'Freezing', (w) => (w.hours[0]?.temp ?? 99) <= 32]];
export function WeatherPage() {
  const { d, err, retry } = useApi<{ list: { g: any; w: Wx | null }[]; past: Past[] }>('weather/week'), [q, set] = useQuery({ f: '' });
  if (err && !d) return <Fail e={err} retry={retry} />; if (!d) return <Load h={220} n={3} />;
  const felt = (w: Wx | null) => w?.roof === 'open' || w?.roof === 'undecided', of = (k: string) => d.list.filter((x) => (k ? x.w && felt(x.w) && F.find((f) => f[0] === k)![2](x.w) : true)), a = of(q.f);
  return <><div className="ph"><div><h1>NFL weather</h1><p>At each stadium now, and at kickoff. Station readings and official forecasts, with the roof taken into account.</p></div><DegSeg /></div>
    <div className="chips" style={{ marginBottom: 16 }}>{F.map(([k, n]) => <Chip key={k} on={q.f === k} onClick={() => set({ f: k })}>{n} <span className="dim">{of(k).length}</span></Chip>)}</div>
    {!a.length ? <div className="card"><Empty t={d.list.length ? 'No games like that this week' : 'No NFL games in the next week'} /></div> : <div className="wxg">{a.map(({ g, w }) => { const h = w?.hours[0] ?? null, shut = w && !felt(w); return <A key={g.id} to={gLink(g.id)} className="card"><div className={`sky sm2 ${tone(h ?? w?.now)} ${shut ? 'shut' : ''}`}><Scene h={shut ? null : h} />
        <div className="row sp"><span className="wtm">{([g.away, g.home] as string[]).map((t) => <span key={t}><Logo l="NFL" t={t} s={30} /><b className="hd">{t === g.home && <i className="at">@ </i>}{team('NFL', t).nick}</b></span>)}</span><span className="r"><span className="hd tt">{deg(h?.temp ?? null)}</span><small>{h ? `${h.text}${shut ? ' outside' : ''}` : 'No forecast yet'}</small></span></div></div>
        <div className="wxr"><span><small>Wind</small><b><Arrow d={h?.dir ?? null} s={13} />{h ? spd(h.wind) : '–'}</b><small>{h?.gust != null && h.gust > (h.wind ?? 0) + 2 ? `gusts ${spd(h.gust, false)}` : ' '}</small></span><span><small>Rain or snow</small><b><Umbrella size={13} />{h?.rain == null ? '–' : `${h.rain}%`}</b><small>at kickoff</small></span><span><small>Right now</small><b>{w?.now ? <><SkyIcon sky={w.now.sky} day={w.now.day} s={16} />{deg(w.now.temp)}</> : '–'}</b><small className="row" style={{ gap: 4 }}>{w?.now ? <><Wind size={11} />{spd(w.now.wind)}</> : ' '}</small></span></div>
        <div className="ftw row sp"><span>{when(g.start)}{w && <span className="dim"> ({there(g.start, w.off)} there)</span>}</span><span className={`rf ${w?.roof ?? ''}`}>{w ? ROOF[w.roof][0] : ''}</span></div></A>; })}</div>}
    <section className="card" style={{ marginTop: 'var(--gap)' }}><div className="t"><h2>What weather has gone with</h2></div><PastTable past={d.past} /></section></>;
}
