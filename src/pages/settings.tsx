import { Download, RotateCcw, Trash2, Upload } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { version } from '../../package.json';
import { toDecimal } from '../../shared/odds.ts';
import { AccountCard } from '../account.tsx';
import { loadBets, saveBets } from '../backup.ts';
import { inSeason } from '../festive.tsx';
import { bets, cash, FRESH, help, odds, PREVIEW, settings, views } from '../lib.ts';
import { A, Card, Seg, Switch } from '../ui.tsx';
import { DegSeg } from '../weather.tsx';
import { COL } from './props.tsx';

const R = ({ n, h, children }: { n: string; h: ReactNode; children?: ReactNode }) => <div className="setl"><div><b>{n}</b><span>{h}</span></div>{children}</div>;
const Num = ({ n, v, on }: { n: string; v: number; on: (x: number) => void }) => <input className="in" aria-label={n} inputMode="decimal" key={v} defaultValue={v} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} onBlur={(e) => { const x = Number(e.target.value); if (x > 0) on(x); else e.target.value = String(v); }} />;
const yes: [string, string][] = [['on', 'On'], ['off', 'Off']];
/** Ten made-up bars, only there to show the colors. */
const DEMO = [6, 9, 4, 8, 10, 5, 9, 7, 3, 8];
export function SettingsPage() {
  const s = settings.use(), up = (p: Partial<typeof s>) => settings.set((x) => ({ ...x, ...p })), B = bets.use(), V = views.use(), [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null), [sure, setSure] = useState(false), off = s.hide ? s.hide.split(',') : [], stake = s.wager === 'unit' ? s.unit : s.amt;
  const restore = async (f?: File) => { if (!f) return; const n = bets.get().length, ok = await loadBets(f); setMsg(ok ? { ok, t: `Restored. ${bets.get().length - n} bets were added.` } : { ok, t: 'That file is not a CourtLine PRO backup. Nothing was changed.' }); };
  return <><div className="ph"><div><h1>Settings</h1><p>Changes save by themselves, in this browser.</p></div></div><div className="grid12 setp">
    {!PREVIEW && <AccountCard />}
    <Card t="Your data" w={`${PREVIEW ? 'w12' : 'w6'} fillh`}><div className="setb">
      <R n="Tracked bets" h={PREVIEW ? `${B.length} in this browser` : `${B.length} saved. With an account they follow you to any browser.`}>{!PREVIEW && <div className="row"><button className="btn" disabled={!B.length} onClick={saveBets}><Download size={15} />Back up</button><label className="btn" style={{ cursor: 'pointer' }}><Upload size={15} />Restore<input type="file" accept="application/json" hidden onChange={(e) => { restore(e.target.files?.[0]); e.target.value = ''; }} /></label></div>}</R>
      {msg && <p className={`sm ${msg.ok ? 'good' : 'bad'}`} role="status">{msg.t}</p>}
      <R n="Saved filters" h={V.length ? 'Remove the ones you no longer use' : 'None yet. Save a set of filters on the props page and it shows here.'}>{V.length > 0 && <div className="setv">{V.map((v, i) => <span key={v.l + v.n + i}>{v.l} {v.n}<button aria-label={`Delete ${v.n}`} onClick={() => views.set((a) => a.filter((x) => x !== v))}><Trash2 size={13} /></button></span>)}</div>}</R>
      <R n="All settings" h="Put everything on this page back to how it started. Bets and saved filters stay.">{sure ? <button className="btn" autoFocus onBlur={() => setSure(false)} onClick={() => { settings.set(() => ({ ...FRESH })); setSure(false); }}>Yes, reset them</button> : <button className="btn" onClick={() => setSure(true)}><RotateCcw size={15} />Reset</button>}</R>
      <R n={`Version ${version}`} h={`Times are in ${Intl.DateTimeFormat().resolvedOptions().timeZone.replace('_', ' ')}`}><div className="row"><A to="/status" className="btn">Data status</A>{!PREVIEW && <button className="btn" onClick={() => help.set({ open: true })}>Get help</button>}</div></R></div></Card>
    <Card t="Appearance" w="w6 fillh"><div className="setb">
      <R n="Theme" h="Black is pure black. Auto follows your device."><Seg label="Theme" v={s.theme} on={(theme) => up({ theme })} o={[['dark', 'Dark'], ['black', 'Black'], ['light', 'Light'], ['auto', 'Auto']]} /></R>
      <R n="Colors" h="Blue and orange are easier to tell apart if red and green look alike"><Seg label="Colors" v={s.cb ? 'b' : 'g'} on={(v) => up({ cb: v === 'b' })} o={[['g', 'Green and red'], ['b', 'Blue and orange']]} /></R>
      <R n="Example" h="Over and under a line, in the colors you picked"><div className="setd" aria-hidden="true">{DEMO.map((x, i) => <i key={i} style={{ height: `${x * 10}%`, background: `var(--${x > 6 ? 'over' : 'under'})` }} />)}</div></R>
      <R n="Games panel" h="The row of games at the top slides by itself, or stays put"><Seg label="Games panel" v={s.still ? 'off' : 'on'} on={(v) => up({ still: v === 'off' })} o={[['on', 'Slides'], ['off', 'Stays put']]} /></R>
      {inSeason() && <R n="Christmas touch" h="Lights, a hat on the logo and a little snow, until 6 January"><Seg label="Christmas touch" v={s.xmas === false ? 'off' : 'on'} on={(v) => up({ xmas: v === 'on' })} o={yes} /></R>}</div></Card>
    <Card t="Odds and wagers" w="w6 fillh"><div className="setb">
      <R n="Odds" h="How prices are written"><Seg label="Odds" v={s.odds} on={(odds) => up({ odds })} o={[['us', 'American'], ['dec', 'Decimal']]} /></R>
      <R n="Weather" h="For the NFL weather pages"><DegSeg /></R>
      <R n="Currency" h="Used for wagers and profit"><Seg label="Currency" v={s.cur} on={(cur) => up({ cur })} o={['₹', '$', '€', '£', 'C$', 'A$'].map((c) => [c, c] as [string, string])} /></R>
      <R n="Wagers" h="How the slip asks for your stake"><Seg label="Wagers" v={s.wager} on={(wager) => up({ wager })} o={[['money', `Amount in ${s.cur}`], ['unit', 'Units']]} /></R>
      {s.wager === 'unit' ? <R n="Unit size" h="What one unit is worth"><span className="row"><b>{s.cur}</b><Num n="Unit size" v={s.unit} on={(unit) => up({ unit })} /></span></R> : <R n="Usual wager" h="What the slip starts with"><span className="row"><b>{s.cur}</b><Num n="Usual wager" v={s.amt} on={(amt) => up({ amt })} /></span></R>}
      <R n="Example" h={<>{cash(stake)} at {odds(-110)} pays back <b className="good">{cash(Math.round(stake * toDecimal(-110)! * 100) / 100)}</b> if it wins</>} /></div></Card>
    <Card t="Player pages" w="w6 fillh"><div className="setb">
      <R n="Games on the chart" h="What a player page opens with"><Seg label="Games" v={s.win} on={(win) => up({ win })} o={[[5, '5'], [10, '10'], [15, '15'], [20, '20'], [30, '30']]} /></R>
      <R n="Closing lines" h="A mark on each bar for the line that night"><Seg label="Closing lines" v={s.closes ? 'on' : 'off'} on={(v) => up({ closes: v === 'on' })} o={yes} /></R>
      <R n="Minutes and usage" h="Two rows under the chart. Snaps and usage in the NFL."><Seg label="Minutes and usage" v={s.strip ? 'on' : 'off'} on={(v) => up({ strip: v === 'on' })} o={yes} /></R>
      <R n="Split combo bars" h="Points, rebounds and assists each get their own part of a bar"><Seg label="Split combo bars" v={s.stack ? 'on' : 'off'} on={(v) => up({ stack: v === 'on' })} o={yes} /></R></div></Card>
    <Card t="Props page" w="w6 fillh"><div className="setb">
      <R n="Start with" h="The league the site opens on"><Seg label="League to start with" v={s.league} on={(league) => up({ league })} o={[['NBA', 'NBA'], ['NFL', 'NFL']]} /></R>
      <R n="Layout" h="Cards are always used on a phone"><Seg label="Layout" v={s.view} on={(view) => up({ view })} o={[['table', 'Table'], ['cards', 'Cards']]} /></R>
      <div className="setl col"><div><b>Columns in the table</b><span>Shot spots are for the NBA only</span></div><div className="setc">{COL.map(([k, n]) => <Switch key={k} on={!off.includes(k)} set={(v) => up({ hide: (v ? off.filter((x) => x !== k) : [...off, k]).join(',') })}>{n}</Switch>)}</div></div></div></Card>
  </div></>;
}
