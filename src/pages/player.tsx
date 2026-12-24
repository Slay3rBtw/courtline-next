import { ChevronDown, Minus, Plus, SlidersHorizontal } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BOOK_ORDER, normBook } from '../../shared/gameline.ts';
import { market, marketName, marketsFor, PERIODS, splitKey, statValue, supportsPeriods, type League } from '../../shared/markets.ts';
import { backText, injTag } from '../../shared/inj.ts';
import { implied as impliedProb, toDecimal } from '../../shared/odds.ts';
import { fairOdds, fairOver, nearest, realPrices, type Ladder, type Main } from '../../shared/quote.ts';
import type { Leg } from '../../shared/grade.ts';
import { ago, day, field, go, legKey, longName, logo, mean, median, num, odds, pct, putLeg, seasonName, settings, sgn, slip, spct, spread, team, toggleLeg, ui, useApi, useMedia, useQuery, when } from '../lib.ts';
import { A, Book, Card, Cut, Empty, Face, Fail, Ghost, gLink, Grade, Hit, Inj, KV, Load, Logo, pLink, Price, Ring, Rk, Seg, Switch, tint, tLink, useReveal, RankChip } from '../ui.tsx';
import { BarLog, Lines, Radar, Spread, Trend } from '../charts.tsx';
import { AssistCard, ShotCard, TY, TypeBar } from '../court.tsx';
import { active, CLEAR, GameFilters, GQ, passes, type Extra, type Q } from '../gamefilters.tsx';
import { FieldCard } from '../field.tsx';
import { PlayerWeather } from '../playerweather.tsx';
import { FaceRow, Hurt, SideList } from './mates.tsx';
import { propLeg } from './props.tsx';
import { KeyDefense } from './allow.tsx';
import { FloorTime, Form, Profile, Snapshot } from './more.tsx';
import { PriceIn } from '../slip.tsx';

type Log = any;
export const hit = (v: number[], line: number): [number, number, number] => [v.filter((x) => x > line).length, v.filter((x) => x < line).length, v.length];
const NUMC = (l: League) => (l === 'NBA' ? [['min', 'MIN'], ['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST'], ['stl', 'STL'], ['blk', 'BLK'], ['tov', 'TO'], ['fg', 'FG'], ['tp', '3P'], ['ft', 'FT'], ['pf', 'PF'], ['pm', '+/−']] : [['snapPct', 'SNAP%'], ['passYds', 'PASS'], ['passTd', 'P TD'], ['int', 'INT'], ['rushAtt', 'CAR'], ['rushYds', 'RUSH'], ['tgts', 'TGT'], ['rec', 'REC'], ['recYds', 'REC YDS'], ['atd', 'TD']]);
const cell = (s: any, k: string) => (k === 'fg' ? `${s.fgm}-${s.fga}` : k === 'tp' ? `${s.tpm}-${s.tpa}` : k === 'ft' ? `${s.ftm}-${s.fta}` : k === 'pm' ? (s.pm == null ? '–' : sgn(s.pm, 0)) : k === 'min' ? Math.round(s.min) : num(s[k]));
const vals = (a: Log[], l: League, k: string) => a.map((g) => statValue(l, g.s, k)).filter((v): v is number => v != null);
const DEF: Q = { m: '', per: '', side: 'over', w: '', line: '', v: '', z: '', ...GQ };

export function PlayerPage({ id }: { id: string }) {
  const l = id.slice(0, 3) as League, side = useMedia('(min-width:1101px)');
  return <div className="lab3">{side && <SideList l={l} id={id} />}<Research key={id} id={id} l={l} side={side} /></div>;
}
function Research({ id, l, side: rowed }: { id: string; l: League; side: boolean }) {
  const { d, err, retry } = useApi(`player/${id}`), mo = useApi(`more/${id}`), foe = useApi(`foe/${l}`), st = settings.use(), S = slip.use(), [q, set] = useQuery(DEF), [more, setMore] = useState(false), [ownPx, setOwnPx] = useState<number | null>(null), [lineDraft, setLineDraft] = useState(''), lineFocused = useRef(false), wide = useMedia('(min-width:1381px)'), phone = useMedia('(max-width:600px)'), rail = useReveal(`${id}${q.m}${!d}`);
  const mks = useMemo(() => { if (!d) return []; const has = new Set(d.props.map((p: any) => splitKey(p.m).base)); return marketsFor(l).filter((m) => (!m.pos || m.pos.includes(d.player.pos) || has.has(m.key)) && (l === 'NBA' || d.logs.length === 0 || d.logs.some((g: Log) => statValue(l, g.s, m.key)) || has.has(m.key))).sort((a, b) => Number(has.has(b.key)) - Number(has.has(a.key))); }, [d]);
  const base = q.m ? splitKey(q.m).base : mks[0]?.key ?? 'pts';
  useEffect(() => { setOwnPx(null); }, [id, base, q.per]);
  const parsedPropLine = (s: string) => { const t = s.trim().replace(',', '.').replace(/\+$/, '').trim(); if (!/^\d+(\.\d+)?$/.test(t)) return null; const n = Math.round(Number(t) * 100) / 100; return Number.isFinite(n) && n >= 0 ? n : null; };
  useEffect(() => {
    if (!d || lineFocused.current) return;
    const per0 = q.m && splitKey(q.m).period ? splitKey(q.m).period : q.per, mk0 = per0 && supportsPeriods(l, base) ? `${per0}.${base}` : base;
    const prop0 = d.props.find((p: any) => p.m === mk0), bin0 = market(l, base)?.binary;
    const auto0 = prop0?.line ?? d.logs.at(-1)?.c[mk0]?.[0] ?? (bin0 ? 0.5 : Math.max(0.5, Math.floor(median(vals(d.logs, l, mk0).slice(-10)) ?? 0) + 0.5));
    setLineDraft(String(q.line ? Number(q.line) : auto0));
  }, [d, l, base, q.m, q.per, q.line]);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || /INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName) || !mks.length || !e.shiftKey) return; const k = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (k) { e.preventDefault(); const i = mks.findIndex((m) => m.key === base); set({ m: mks[(i + k + mks.length) % mks.length].key, line: '' }); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); });
  if (err && !d) return err === 'Not found' ? <div className="card"><Empty t="We have no player with that ID" /></div> : <Fail e={err} retry={retry} />;
  if (!d) return <Load h={170} n={4} />;
  const P = d.player, side = q.side === 'under' ? 'under' : 'over', so = side === 'over' ? 0 : 1, per = q.m && splitKey(q.m).period ? splitKey(q.m).period : q.per, mk = per && supportsPeriods(l, base) ? `${per}.${base}` : base, prop = d.props.find((p: any) => p.m === mk), all: Log[] = d.logs, g = d.game;
  const bin = market(l, base)?.binary, auto = prop?.line ?? all.at(-1)?.c[mk]?.[0] ?? (bin ? 0.5 : Math.max(0.5, Math.floor(median(vals(all, l, mk).slice(-10)) ?? 0) + 0.5)), line = q.line ? Number(q.line) : auto, setLine = (n: number, syncDraft = true) => { const clean = Math.max(0, Math.round(n * 100) / 100); if (syncDraft) setLineDraft(String(clean)); set({ line: clean === auto ? '' : String(clean) }); };
  const X: Extra = { foe: foe.d, base, mk, pos: d.dvp?.pos ?? P.pos, season: d.season, line, prev: new Map(all.map((x, i) => [x.g, i ? statValue(l, all[i - 1].s, mk) : null])) }, f = all.filter((x) => passes(x, q, l, base, d.ranks, X)), W: [string, string, Log[]][] = [['5', 'L5', f.slice(-5)], ['10', 'L10', f.slice(-10)], ['15', 'L15', f.slice(-15)], ['20', 'L20', f.slice(-20)], ['30', 'L30', f.slice(-30)], ['szn', `${seasonName(l, d.season)}`, f.filter((x) => x.sn === d.season)], ...(d.opp ? [['h2h', `vs ${d.opp}`, f.filter((x) => x.opp === d.opp)] as [string, string, Log[]]] : []), ['all', 'All', f]], own = /^n(\d+)$/.exec(q.w), wk = own ? q.w : W.some((x) => x[0] === q.w) ? q.w : String(phone ? Math.min(10, st.win) : st.win), win = own ? f.slice(-Number(own[1])) : (W.find((x) => x[0] === wk) ?? W[3])[2];
  const live = g?.state === 'in', canBet = !!g && g.state !== 'post', wv = vals(win, l, mk), h = hit(wv, line), missing = win.length - wv.length, cur = all.filter((x) => x.sn === d.season), nf = active(q), books: Main[] = canBet ? prop?.books ?? [] : [], ladders: Ladder[] = canBet ? d.alts.map((a: any) => ({ b: a.b, r: a.m[mk] ?? [] })).filter((a: Ladder) => a.r.length) : [], pxAll = (s: 'over' | 'under', atLine = line) => realPrices(s, atLine, books, ladders).map((r) => ({ ...r, l: atLine })), px = (s: 'over' | 'under', atLine = line) => { const r = pxAll(s, atLine)[0]; return r ?? (atLine === auto ? prop?.[s] ?? null : null); }, best = px(side), sideAll = pxAll(side), fair = fairOver(line, books, ladders), fairA = fairOdds(fair == null ? null : so ? 1 - fair : fair), near = best ? [] : nearest(side, line, books, ladders), imp = best ? impliedProb(best.a) : null, rate = h[2] ? h[so] / h[2] : null;
  const makeLeg = (atLine: number): Leg | null => { if (!canBet) return null; const qAt = px(side, atLine); return propLeg(l, { g: g.id, m: mk, line: atLine }, P, g, side, { l: atLine, a: ownPx ?? qAt?.a ?? null, b: ownPx != null ? null : qAt?.b ?? null }); };
  const customLeg = makeLeg(line), existingLeg = customLeg ? S.find((x) => legKey(x) === legKey(customLeg)) : undefined, sameExact = !!customLeg && !!existingLeg && existingLeg.odds === customLeg.odds && existingLeg.book === customLeg.book;
  const onAdd = () => {
    const typed = parsedPropLine(lineDraft) ?? line;
    if (typed !== line) setLine(typed);
    const next = makeLeg(typed);
    if (!next) return;
    const prev = S.find((x) => legKey(x) === legKey(next));
    if (prev && prev.odds === next.odds && prev.book === next.book) { toggleLeg(next); return; }
    putLeg(next);
    if (innerWidth > 1500) ui.set({ open: true });
  };
  const gr = prop?.gr ?? d.grades[base], T = team(l, P.team), O = d.opp ? team(l, d.opp) : null, parts = market(l, base)!.stats, combo = parts.length > 1 && !per && st.stack, strips = st.strip ? (l === 'NBA' ? ['Min', 'Usg'] : ['Snap%']) : [];
  // Points show where the player shoots and assists show where the passes land. A stat made of both gets a switch, one court at a time.
  const mix = [parts.includes('pts') || ['dd', 'td', 'fpts'].includes(base), parts.includes('ast') || ['dd', 'td', 'fpts'].includes(base)], zones = mix[0] && mix[1] ? 'both' : mix[1] ? 'ast' : 'pts', court = zones === 'both' ? (q.z === 'ast' ? 'ast' : 'pts') : zones;
  const field2 = l === 'NFL' && (d.zones?.pz?.some((x: number) => x) || (d.zones?.rg?.some((x: number) => x) && /QB|RB|FB/.test(P.pos))), TABS: [string, string][] = [['', 'Overview'], ['profile', 'Profile'], ...(l === 'NBA' ? [['shots', zones === 'both' ? 'Zones' : zones === 'ast' ? 'Assist zones' : 'Shooting zones'], ['floor', 'Floor time']] : [...(field2 ? [['shots', 'Field maps']] : []), ['weather', 'Weather']]) as [string, string][], ['splits', d.opp ? 'Splits and opponent' : 'Splits'], ['team', 'Role and teammates']], tab = TABS.some((t) => t[0] === q.v) ? q.v : '';
  const flt = <GameFilters q={{ ...q, w: wk }} set={set} d={d} l={l} base={base} mk={mk} line={line} so={so} all={all} x={X} shown={win.length} vals={vals} hit={hit} />;
  /* The injury report's own switch for the "without this teammate" filter. It opens this season, which is what the number beside the player is built from, and the count follows the other filters that are on. */
  const gone = q.wo ? q.wo.split(',').map(Number) : [], sans = (i: number) => { const on = gone.includes(i), rest = gone.filter((y) => y !== i && y !== ~i); return { on, n: all.filter((x) => x.sn === d.season && passes(x, { ...q, wo: [...rest, i].join(',') }, l, base, d.ranks, X)).length, flip: () => { set({ wo: (on ? rest : [...rest, i]).join(','), w: on ? (q.w === 'szn' ? '' : q.w) : 'szn' }); if (!on) { const e = document.querySelector('.work'); if (e && e.getBoundingClientRect().top < 0) e.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); } } }; };
  // Without prices the right column is short, so the percentile card moves there.
  const priced = !!prop || ladders.length > 0, snap = <Snapshot m={mo.d} l={l} open={() => set({ v: 'profile' })} />;
  return <div className="stack">
    <section className="hero" style={field(T)}>
      <div className="hb fld"><Ghost l={l} t={P.team} style={{ height: 330, right: '18%', top: -66 }} /><Cut id={P.id} w={232} h={186} />
        <div className="who1"><div className="row wrap" style={{ gap: '6px 10px' }}><h1 className="nm">{P.name}</h1><Inj i={P.inj} full l={l} /></div><div className="mut" style={{ marginTop: 9 }}><A to={tLink(l, P.team)}>{T.city} {T.nick}</A> · {P.pos}{P.jersey ? ` · #${P.jersey}` : ''}</div><div style={{ marginTop: 3 }}>{g ? <A to={gLink(g.id)} className="u b">{d.home ? 'vs' : '@'} {O!.nick}, {g.state === 'in' ? g.detail : when(g.start)}</A> : <span className="dim">{P.roster ? 'No game scheduled' : 'Not on a current roster'}</span>}</div></div>
        <div className="nums"><div className="c"><Ring v={rate} s={phone ? 92 : 112} c={rate == null ? undefined : rate >= 0.55 ? '#45dd95' : rate <= 0.45 ? '#ff8086' : '#fff'}><b>{pct(rate)}</b><span>{h[so]} of {h[2]}</span></Ring><div className="xs mut" style={{ marginTop: 5 }}>{imp != null ? `price needs ${pct(imp)}` : 'hit rate'}</div></div>
          {gr && <div className="c"><Grade g={gr} side={side} opp={d.opp} big /><div className="xs mut" style={{ marginTop: 9 }}>matchup{d.opp ? ` vs ${d.opp}` : ''}</div></div>}</div></div>
      <div className="mks" ref={rail} role="group" aria-label="Stat">{mks.map((m) => { const p = d.props.find((x: any) => x.m === m.key); return <button key={m.key} aria-pressed={m.key === base} onClick={() => set({ m: m.key, line: '', per: supportsPeriods(l, m.key) ? per : '' })}>{m.label}{p && !m.binary && m.key !== 'atd' && <span>{p.line}</span>}</button>; })}</div>
      <div className="bet"><div className="row wrap"><div className="stp"><button aria-label="Lower the line" onClick={() => setLine((parsedPropLine(lineDraft) ?? line) - 1)}><Minus size={14} /></button><input aria-label="Line" inputMode="decimal" autoComplete="off" value={lineDraft} onFocus={(e) => { lineFocused.current = true; e.target.select(); }} onChange={(e) => { const v = e.target.value; setLineDraft(v); const n = parsedPropLine(v); if (n != null) setLine(n, false); }} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} onBlur={(e) => { lineFocused.current = false; const n = parsedPropLine(e.target.value); if (n == null) setLineDraft(String(line)); else setLine(n, true); }} /><button aria-label="Raise the line" onClick={() => setLine((parsedPropLine(lineDraft) ?? line) + 1)}><Plus size={14} /></button></div>
          {(['over', 'under'] as const).map((s) => <button key={s} className="sb" aria-pressed={side === s} onClick={() => set({ side: s })}><span className="b">{s === 'over' ? 'Over' : 'Under'}</span>{((b) => (b ? <b className="r">{b.l !== line && <span className="xs dim">{b.l} </span>}{odds(b.a)}</b> : <span className="dim" title="No book we follow prices this">–</span>))(px(s))}</button>)}
          {canBet && <PriceIn v={ownPx} on={setOwnPx} w={88} ph={best ? odds(best.a) : 'Your price'} />}
          {customLeg && <button className={`btn${sameExact ? '' : ' p'}`} style={{ height: 42 }} aria-pressed={sameExact} aria-label={`${sameExact ? 'Remove' : existingLeg ? 'Update' : 'Add'} the ${side} ${sameExact ? 'from' : 'to'} your slip`} onClick={onAdd}><Plus size={16} />{sameExact ? 'Added' : existingLeg ? 'Update' : 'Add'}</button>}</div>
          <div className="sm mut lnote" aria-live="polite">{(() => {
            const popEl = canBet && (books.length > 0 || ladders.length > 0 || d.props.length > 0 || d.alts.length > 0) && (
              <AllBooksPop l={l} mk={mk} side={side} line={line} marketLabel={marketName(l, mk, true)} books={books} ladders={ladders} allProps={d.props} allAlts={d.alts} best={best} overAll={pxAll('over')} underAll={pxAll('under')} onPick={(s, a, at) => { if (at !== line) setLine(at); set({ side: s }); setOwnPx(a); }} onJump={(m, ln, s, a) => { const bm = splitKey(m); set({ m: bm.base, per: bm.period || '', line: String(ln), side: s }); setLineDraft(String(ln)); setOwnPx(a); }} />
            );
            if (live) return <span className="row wrap" style={{ gap: 6 }}><span>Live game — set your line and price to track it.{best ? <> Pre-game {side} was {odds(best.a)} <Book b={best.b} />.</> : ''}</span>{popEl}</span>;
            if (best) return <span className="row wrap" style={{ gap: 6 }}>{popEl}{(sideAll.length ? sideAll : [best]).map((x, i) => <button key={x.b} type="button" className={`pr pr-sm${i === 0 && sideAll.length > 1 ? ' bestb' : ''}`} title={`Use ${x.b} ${odds(x.a)}`} onClick={() => setOwnPx(x.a)}><span>{odds(x.a)}</span><Book b={x.b} iconOnly s={14} /></button>)}</span>;
            if (near.length) return <span className="row wrap" style={{ gap: 6 }}><span>No book offers the {side} at {line}.</span>{popEl}<span>Closest</span>{near.map((x) => <button key={x.l} className="pr pr-sm" onClick={() => setLine(x.l)} title={`${side === 'over' ? 'Over' : 'Under'} ${x.l} at ${x.b}`}><span className="dim">{x.l}</span><span>{odds(x.a)}</span><Book b={x.b} iconOnly s={14} /></button>)}</span>;
            if (prop) return <span className="row wrap" style={{ gap: 6 }}><span>No book we follow offers the {side} here.</span>{popEl}<span>Enter your price to track it.</span></span>;
            if (line === auto) return <span className="row wrap" style={{ gap: 6 }}><span>{all.at(-1)?.c[mk] ? 'No live price. Enter your price to track this line.' : 'No price. Recent median shown — enter your price to track it.'}</span>{popEl}</span>;
            return <span className="row wrap" style={{ gap: 6 }}><span>Enter your price to track this custom line.</span>{popEl}</span>;
          })()}
          {fairA != null && <span title="Our estimate: the books' own prices with their margin taken out, and read between the nearest priced lines where nobody prices this one. It is not an offer.">Fair odds about <b className="ink">{odds(fairA)}</b></span>}{line !== auto && <button className="u" onClick={() => set({ line: '' })}>Back to {auto}</button>}</div></div>
      {P.inj && <div className="xs mut el" style={{ padding: '6px 14px', borderTop: '1px solid var(--ln2)' }} title={P.inj.note}><b className="bad">{injTag(P.inj)?.name}{P.inj.part ? `, ${P.inj.part}` : ''}{backText(l, P.inj) ? `, expected back ${backText(l, P.inj)!.t}` : ''}.</b> {P.inj.note}</div>}
      <div className="tabs" style={{ borderTop: '1px solid var(--ln2)', borderBottom: 0, padding: '0 8px' }} role="tablist" aria-label="Research">{TABS.map(([k, n]) => <button key={k} role="tab" aria-selected={k === tab} onClick={() => set({ v: k })}>{n}</button>)}</div>
    </section>
    {tab === '' && <section className={`card ${so ? 'flip' : ''}`} style={{ overflow: 'hidden' }}>
      <div className="work"><div style={{ minWidth: 0 }}>
        <div className="wins" role="group" aria-label="Games shown">{W.map(([k, n, a]) => { const x = hit(vals(a, l, mk), line), r = x[2] ? x[so] / x[2] : null; return <button key={k} aria-pressed={k === wk} onClick={() => set({ w: k })}><span className="cap">{n}</span><b className={`noflip ${r == null ? 'dim' : r >= 0.6 ? 'up' : r <= 0.4 ? 'dn' : ''}`}>{pct(r)}</b><span className="xs dim">{x[2] ? `${x[so]}/${x[2]}` : 'none'}</span></button>; })}</div>
        <div className="row wrap sp" style={{ padding: '9px 13px 0', gap: '8px 14px' }}><div className="row wrap" style={{ gap: 8 }}>{supportsPeriods(l, base) && <Seg label="Period" v={per} on={(v) => set({ per: v, m: base, line: '' })} o={PERIODS.map((p) => [p.key, p.key ? p.label : 'Game'] as const)} />}</div><div className="row wrap" style={{ gap: 13 }}><Switch on={st.closes} set={(v) => settings.set((s) => ({ ...s, closes: v }))} title="The number the book closed at that night">Closing lines</Switch>{parts.length > 1 && !per && <Switch on={st.stack} set={(v) => settings.set((s) => ({ ...s, stack: v }))}>Stack</Switch>}<Switch on={st.strip} set={(v) => settings.set((s) => ({ ...s, strip: v }))}>{l === 'NBA' ? 'Minutes and usage' : 'Snaps'}</Switch>{!wide && <button className={`btn${nf ? ' on' : ''}`} aria-expanded={more} onClick={() => { setMore(!more); if (!more) requestAnimationFrame(() => document.querySelector('.gf')?.scrollIntoView({ block: 'start', behavior: 'smooth' })); }}><SlidersHorizontal size={14} />Filters{nf ? ` · ${nf}` : ''}</button>}</div></div>
        <div style={{ padding: '4px 8px 8px 10px' }}>{!wv.length ? <Empty t={win.length ? 'This stat was not recorded for these games' : 'No games match these filters'}>{nf > 0 && <button className="btn" onClick={() => set(CLEAR)}>Clear filters</button>}</Empty> : <BarLog h={wide ? 440 : 310} line={line} setLine={setLine} step={1} closes={st.closes} avg={mean(wv)} strips={strips}
          next={g && g.state === 'pre' ? { img: logo(l, d.opp), top: d.opp, bot: 'Next', proj: d.projs[mk]?.mean ?? null, tip: <><b>{d.home ? 'vs' : '@'} {O!.nick}, {when(g.start)}</b>{d.projs[mk] ? <><KV k="Our projection" v={d.projs[mk].mean} />{d.projs[mk].min && <KV k="Expected minutes" v={d.projs[mk].min} />}</> : <KV k="Projection" v="Not modeled" />}</> } : null}
          d={win.map((x) => { const v = statValue(l, x.s, mk), c = x.c[mk]; return { v, key: x.g, img: logo(l, x.opp), top: `${x.h ? '' : '@'}${x.opp}`, bot: l === 'NFL' ? `W${x.wk}` : day(x.t, { month: 'numeric', day: 'numeric' }), close: c?.[0] ?? null, b2b: l === 'NBA' && x.rest === 0, parts: combo ? parts.map((k) => ({ n: market(l, k)?.short.slice(0, 3).toLowerCase() ?? k, v: x.s[k] ?? 0 })) : undefined, strip: l === 'NBA' ? [x.s.min, x.u] : [x.s.snapPct ?? null], href: () => go(gLink(x.g)), tip: <LogTip x={x} v={v} c={c} l={l} mk={mk} mates={d.mates} /> }; })} />}</div>
        <Strip win={win} cur={cur} l={l} mk={mk} P={P} /><Covers win={win} mk={mk} l={l} so={so} missing={missing} /></div>
        {(wide || more) && flt}</div>
    </section>}
    {!rowed && <FaceRow l={l} id={id} mk={mk} so={so} />}
    <div className="grid12">
      {tab === '' && <><div className={`w12 ovc${d.opp ? '' : ' solo'}${mo.d?.me ? '' : ' nosnp'}`}><div className="ov">
          <div className="ovm"><KeyDefense key={`${d.opp}${base}`} l={l} opp={d.opp} pos={d.dvp?.pos ?? P.pos} base={base} side={side} home={d.home} w="" />
            <Outcome v={wv} line={line} prop={prop} best={best} fair={fair} so={so} model={prop?.model} d={d} l={l} f={all} mk={mk} base={base} />
            <div className="ovp"><Form d={d} l={l} mk={mk} line={line} />{priced && snap}</div></div>
          <div className="ovs"><Hurt d={d} l={l} mk={mk} sans={sans} /><Prices d={d} prop={prop} mk={mk} l={l} P={P} line={line} setLine={setLine} books={books} ladders={ladders} onJump={(m: string, ln: number, s: 'over' | 'under', a: number) => { const bm = splitKey(m); set({ m: bm.base, per: bm.period || '', line: String(ln), side: s }); setLineDraft(String(ln)); setOwnPx(a); }} />
            {d.opp && <Matchup d={d} l={l} base={base} gr={gr} side={side} />}{!priced && snap}</div></div></div>
        <LogCard a={[...f].reverse()} l={l} mk={mk} line={line} so={so} /></>}
      {tab === 'profile' && <Profile m={mo.d} l={l} d={d} />}
      {tab === 'shots' && (l === 'NBA' ? <>{zones === 'both' && <div className="w12"><Seg label="Zones" v={court} on={(z) => set({ z: z === 'ast' ? z : '' })} o={[['pts', 'Shooting'], ['ast', 'Assists']]} /></div>}{court === 'ast' ? <AssistCard d={d} id={id} /> : <><ShotCard d={d} id={id} /><ShotTypes d={d} l={l} /></>}</> : <FieldCard d={d} />)}
      {tab === 'weather' && <PlayerWeather d={d} mk={mk} line={line} so={so} />}
      {tab === 'floor' && <FloorTime m={mo.d} d={d} />}
      {tab === 'splits' && <><Splits d={d} l={l} mk={mk} base={base} line={line} so={so} q={q} set={(p: Q) => set({ ...p, v: '' })} /><SimilarCard d={d} l={l} mk={mk} so={so} /><KeyDefense key={`${d.opp}${base}`} l={l} opp={d.opp} pos={d.dvp?.pos ?? P.pos} base={base} side={side} home={d.home} /><Allows d={d} l={l} /></>}
      {tab === 'team' && <><Mates d={d} l={l} mk={mk} line={line} so={so} /><Role d={d} l={l} mk={mk} base={base} cur={cur} /></>}
    </div>
  </div>;
}
/** Averages for the games on screen, each against this season's average. */
function Strip({ win, cur, l, mk, P }: any) {
  const K: [string, string][] = l === 'NBA' ? [['min', 'MIN'], ['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST'], ['tpm', '3PM'], ['fga', 'FGA']] : P.pos === 'QB' ? [['passYds', 'PASS'], ['passAtt', 'ATT'], ['passTd', 'TD'], ['rushYds', 'RUSH']] : P.pos === 'RB' ? [['snapPct', 'SNAP%'], ['rushAtt', 'CAR'], ['rushYds', 'RUSH'], ['tgts', 'TGT'], ['recYds', 'REC']] : P.pos === 'K' ? [['kpts', 'PTS'], ['fgm', 'FG'], ['xpm', 'XP']] : [['snapPct', 'SNAP%'], ['tgts', 'TGT'], ['rec', 'REC'], ['recYds', 'YDS'], ['atd', 'TD']], av = (a: Log[], k: string) => mean(a.map((x) => x.s[k]).filter((v: any) => v != null)), U = (a: Log[]) => mean(a.map((x) => x.u).filter((v: any) => v != null)), own = vals(win, l, mk);
  const C: [string, number | null, number | null][] = [[`AVG ${marketName(l, mk, true)}`, mean(own), mean(vals(cur, l, mk))], ['MEDIAN', median(own), median(vals(cur, l, mk))], ...K.filter(([k]) => k !== mk).map(([k, n]) => [n, av(win, k), av(cur, k)] as [string, number | null, number | null]), ...(l === 'NBA' ? [['USG%', U(win), U(cur)] as [string, number | null, number | null]] : [])];
  return <div style={{ borderTop: '1px solid var(--ln2)', padding: '9px 14px' }}><div className="sts">{C.map(([n, a, b]) => { const x = a != null && b != null ? a - b : null; return <div key={n}><span className="cap">{n}</span><b>{num(a)}</b><span className={`d ${x == null || Math.abs(x) < 0.05 ? 'dim' : x > 0 ? 'good' : 'bad'}`} title="Against this season's average">{x == null ? <>&nbsp;</> : sgn(x)}</span></div>; })}</div></div>;
}
const LogTip = ({ x, v, c, l, mk, mates }: any) => <><b>{x.h ? 'vs' : '@'} {x.opp}, {day(x.t, { month: 'short', day: 'numeric', year: 'numeric' })}</b><div className="hd" style={{ fontSize: 24, margin: '3px 0 5px' }}>{v ?? '–'} <span className="sm dim">{marketName(l, mk, true)}</span></div>{c && <KV k="Closing line" v={`${c[0]}${c[1] != null ? ` (${odds(c[1])} / ${odds(c[2])})` : ''}`} />}{c && c[3] != null && c[3] !== c[0] && <KV k="Opened at" v={c[3]} />}{l === 'NBA' ? <><KV k="Minutes" v={Math.round(x.s.min)} />{x.u != null && <KV k="Usage" v={`${x.u}%`} />}<KV k="Pts / Reb / Ast" v={`${x.s.pts} / ${x.s.reb} / ${x.s.ast}`} /><KV k="Shooting" v={`${x.s.fgm}-${x.s.fga}, ${x.s.tpm}-${x.s.tpa} from 3`} /></> : <>{x.s.snapPct != null && <KV k="Snaps" v={`${x.s.snaps} (${x.s.snapPct}%)`} />}{x.s.passAtt > 4 && <KV k="Passing" v={`${x.s.cmp}/${x.s.passAtt}`} />}{x.s.tgts > 0 && <KV k="Catches" v={`${x.s.rec} of ${x.s.tgts}`} />}{x.s.rushAtt > 0 && <KV k="Carries" v={x.s.rushAtt} />}</>}<KV k="Result" v={`${x.pf > x.pa ? 'Won' : x.pf < x.pa ? 'Lost' : 'Tied'} ${x.pf}-${x.pa}`} />{x.rest != null && l === 'NBA' && <KV k="Rest" v={x.rest === 0 ? 'Back-to-back' : `${x.rest} ${x.rest === 1 ? 'day' : 'days'}`} />}{x.out.length > 0 && <KV k="Without" v={x.out.map((i: number) => mates[i].name.split(' ').at(-1)).join(', ')} />}</>;

/** Against the number the book actually hung each night, which is a harder test than today's line. */
function Covers({ win, mk, l, so, missing }: any) {
  const a = win.filter((x: Log) => x.c[mk] && statValue(l, x.s, mk) != null), D = a.map((x: Log) => statValue(l, x.s, mk)! - x.c[mk][0]), w = D.filter((x: number) => (so ? x < 0 : x > 0)).length;
  return <div className="src row wrap" style={{ gap: '4px 18px' }}>{a.length >= 3 && <><span><b className="ink">{w} of {a.length}</b> beat the real closing line as {so ? 'unders' : 'overs'}</span><span>average closing line <b>{num(mean(a.map((x: Log) => x.c[mk][0])))}</b></span><span>average result against it <b>{sgn(mean(D))}</b></span></>}{missing > 0 && <span>{missing} {missing === 1 ? 'game' : 'games'} left out: play-by-play did not match the box score</span>}<span>{l === 'NBA' ? 'Source: ESPN box scores' : 'Source: official NFL stats via nflverse'}</span></div>;
}

/* ---------- cards ---------- */
function bookMarketOptions(book: string, curMk: string, allProps: any[], allAlts: any[]) {
  const map = new Map<string, Map<number, [number | null, number | null]>>();
  const put = (m: string, ln: number, o: number | null | undefined, u: number | null | undefined) => {
    if (o == null && u == null) return;
    const byL = map.get(m) ?? map.set(m, new Map()).get(m)!;
    const prev = byL.get(ln) ?? [null, null];
    byL.set(ln, [o ?? prev[0], u ?? prev[1]]);
  };
  for (const a of allAlts ?? []) {
    if (normBook(a.b) !== book) continue;
    for (const [m, rungs] of Object.entries(a.m ?? {})) {
      for (const r of (rungs as any[]) ?? []) put(m, r[0], r[1] ?? null, r[2] ?? null);
    }
  }
  for (const p of allProps ?? []) {
    for (const b of p.books ?? []) {
      if (normBook(b.b) !== book) continue;
      put(p.m, b.l, b.o ?? null, b.u ?? null);
    }
  }
  return [...map.entries()]
    .map(([m, byL]) => ({ m, rows: [...byL.entries()].sort((a, b) => a[0] - b[0]).map(([ln, [o, u]]) => ({ ln, o, u })) }))
    .sort((a, b) => Number(b.m === curMk) - Number(a.m === curMk) || a.m.localeCompare(b.m));
}
function AllBooksPop({ l, mk, side, line, marketLabel, books, ladders, allProps, allAlts, best, overAll, underAll, onPick, onJump }: { l: League; mk: string; side: 'over' | 'under'; line: number; marketLabel: string; books: Main[]; ladders: Ladder[]; allProps: any[]; allAlts: any[]; best: { b: string; a: number; l: number } | null; overAll: { b: string; a: number; l: number }[]; underAll: { b: string; a: number; l: number }[]; onPick: (s: 'over' | 'under', a: number, atLine: number) => void; onJump: (m: string, ln: number, s: 'over' | 'under', a: number) => void }) {
  const [open, setOpen] = useState(false), [only, setOnly] = useState(''), btn = useRef<HTMLButtonElement>(null), panel = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; maxH: number }>({ top: 0, left: 0, maxH: 420 });
  const allBk = useMemo(() => {
    const extra = [...new Set([...books.map((x) => normBook(x.b)), ...ladders.map((x) => normBook(x.b)), ...allAlts.map((x) => normBook(x.b))])].filter((b) => !(BOOK_ORDER as readonly string[]).includes(b));
    return [...BOOK_ORDER, ...extra];
  }, [books, ladders, allAlts]);
  const place = () => {
    const r = btn.current?.getBoundingClientRect(); if (!r) return;
    const w = Math.min(356, innerWidth - 20), left = Math.max(10, Math.min(r.left, innerWidth - w - 10));
    const below = innerHeight - r.bottom - 16, above = r.top - 16;
    if (below >= 220 || below >= above) setPos({ top: r.bottom + 6, left, maxH: Math.max(180, Math.min(440, below)) });
    else { const h = Math.max(180, Math.min(440, above)); setPos({ top: Math.max(10, r.top - h - 6), left, maxH: h }); }
  };
  useEffect(() => {
    if (!open) return;
    place();
    const onDown = (e: PointerEvent) => { if (!btn.current?.contains(e.target as Node) && !panel.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    addEventListener('pointerdown', onDown); addEventListener('keydown', onKey); addEventListener('resize', place); addEventListener('scroll', place, true);
    return () => { removeEventListener('pointerdown', onDown); removeEventListener('keydown', onKey); removeEventListener('resize', place); removeEventListener('scroll', place, true); };
  }, [open, only]);
  const bestO = Math.max(...overAll.map((x) => toDecimal(x.a) ?? 0), 0), bestU = Math.max(...underAll.map((x) => toDecimal(x.a) ?? 0), 0);
  const activeCount = new Set([...overAll.map((x) => normBook(x.b)), ...underAll.map((x) => normBook(x.b))]).size;
  const singleOpts = useMemo(() => (only ? bookMarketOptions(only, mk, allProps, allAlts) : []), [only, mk, allProps, allAlts]);
  return <>
    <button ref={btn} type="button" className="bkdd-t" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((v) => !v)}>
      {best ? <><span>Best {side} at</span><Book b={best.b} name s={15} /><b>{odds(best.a)}</b><span className="bkdd-c">{activeCount}/{allBk.length}</span></> : <><span>All books</span><span className="bkdd-c">{activeCount}/{allBk.length}</span></>}
      <ChevronDown size={13} className="bkdd-chev" />
    </button>
    {open && <div ref={panel} className="bkdd-pn" role="dialog" aria-label={`All betting providers for ${marketLabel} ${line}`} style={{ top: pos.top, left: pos.left, maxHeight: pos.maxH, display: 'flex', flexDirection: 'column' }}>
      <div className="bkdd-top"><b>{only ? <Book b={only} name s={15} /> : `${marketLabel} ${line}`}</b><span className="xs dim">{only ? `${singleOpts.reduce((n, g) => n + g.rows.length, 0)} options` : `${activeCount} of ${allBk.length} offering`}</span></div>
      <div className="bkdd-tabs" role="tablist" aria-label="Filter by provider">
        <button type="button" role="tab" aria-selected={!only} onClick={() => setOnly('')}>All</button>
        {allBk.map((b) => <button key={b} type="button" role="tab" aria-selected={only === b} title={b} aria-label={b} onClick={() => setOnly(b)}><Book b={b} iconOnly s={14} /></button>)}
      </div>
      {!only ? <>
        <div className="bkdd-h xs dim"><span>Provider</span><span className="r">Over {line}</span><span className="r">Under {line}</span></div>
        {allBk.map((b) => {
          const o = overAll.find((x) => normBook(x.b) === b), u = underAll.find((x) => normBook(x.b) === b), m = books.find((x) => normBook(x.b) === b);
          const topO = !!o && overAll.length > 1 && (toDecimal(o.a) ?? 0) === bestO, topU = !!u && underAll.length > 1 && (toDecimal(u.a) ?? 0) === bestU;
          const altMain = !o && !u && m && m.l !== line && (m.o != null || m.u != null);
          const lineOnly = !o && !u && m && m.l === line && m.o == null && m.u == null;
          return <div key={b} className="bkdd-r">
            <div className="bkdd-b">
              <button type="button" className="bkdd-bkbtn" title={`Show all ${b} options`} onClick={() => setOnly(b)}><Book b={b} name s={16} /></button>
              {altMain && <button type="button" className="bkdd-sub" onClick={() => { onPick(side, (side === 'over' ? m.o : m.u) ?? (m.o ?? m.u)!, m.l); setOpen(false); }}>at {m.l}</button>}
              {lineOnly && <span className="xs dim" style={{ paddingLeft: 21 }}>line only</span>}
            </div>
            <div className="r">{o ? <button type="button" className={`pr pr-sm${topO ? ' bestb' : ''}`} onClick={() => { onPick('over', o.a, line); setOpen(false); }}>{odds(o.a)}</button> : <span className="dim">–</span>}</div>
            <div className="r">{u ? <button type="button" className={`pr pr-sm${topU ? ' bestb' : ''}`} onClick={() => { onPick('under', u.a, line); setOpen(false); }}>{odds(u.a)}</button> : <span className="dim">–</span>}</div>
          </div>;
        })}
      </> : <div className="bkdd-list" style={{ minHeight: 0, flex: '1 1 auto', overflowY: 'auto' }}>
        {!singleOpts.length ? <p className="xs dim pad" style={{ padding: '14px 4px' }}>{only} has no priced options up for this player right now.</p> : singleOpts.map((grp) => (
          <div key={grp.m} className="bkdd-grp">
            <div className="bkdd-gh xs"><b>{marketName(l, grp.m)}</b><span className="dim">{grp.rows.length} {grp.rows.length === 1 ? 'line' : 'lines'}</span></div>
            <div className="bkdd-h xs dim"><span>Line</span><span className="r">Over</span><span className="r">Under</span></div>
            {grp.rows.map((r) => (
              <div key={r.ln} className={`bkdd-r${grp.m === mk && r.ln === line ? ' cur' : ''}`}>
                <span className="b">{r.ln}</span>
                <div className="r">{r.o != null ? <button type="button" className="pr pr-sm" onClick={() => { onJump(grp.m, r.ln, 'over', r.o!); setOpen(false); }}>{odds(r.o)}</button> : <span className="dim">–</span>}</div>
                <div className="r">{r.u != null ? <button type="button" className="pr pr-sm" onClick={() => { onJump(grp.m, r.ln, 'under', r.u!); setOpen(false); }}>{odds(r.u)}</button> : <span className="dim">–</span>}</div>
              </div>
            ))}
          </div>
        ))}
      </div>}
      <div className="bkdd-foot"><button type="button" className="u xs mut" onClick={() => { setOpen(false); document.querySelector('.prc')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}>Jump to full price table &amp; chart ↓</button></div>
    </div>}
  </>;
}
function Prices({ d, prop, mk, l, P, line, setLine, books, ladders, onJump }: any) {
  const h = useApi<any[]>(prop && d.game ? `hist/${d.game.id}/${P.id}/${mk}` : null), box = useRef<HTMLDivElement>(null), [onlyBk, setOnlyBk] = useState(''), COL: Record<string, string> = { DraftKings: '#74c31e', Unibet: 'var(--ac)', Bovada: '#ef5350', Polymarket: '#4c82ff' }, DS: Record<string, string> = { Unibet: '6 3', Bovada: '2 3', Polymarket: '4 2' };
  // Keep the picked line in view as it moves.
  useEffect(() => { const b = box.current, x = b?.querySelector<HTMLElement>('[data-on]'); if (b && x) b.scrollTop = x.offsetTop - b.clientHeight / 2; }, [line, mk, !!h.d, onlyBk]);
  const allBk = useMemo(() => {
    const extra = [...new Set([...(d.props ?? []).flatMap((p: any) => (p.books ?? []).map((b: any) => normBook(b.b))), ...(d.alts ?? []).map((a: any) => normBook(a.b))])].filter((b) => !(BOOK_ORDER as readonly string[]).includes(b));
    return [...BOOK_ORDER, ...extra];
  }, [d.props, d.alts]);
  const fBooks = onlyBk ? books.filter((b: Main) => normBook(b.b) === onlyBk) : books;
  const fLadders = onlyBk ? ladders.filter((a: Ladder) => normBook(a.b) === onlyBk) : ladders;
  const fPropBooks = prop ? (onlyBk ? prop.books.filter((b: any) => normBook(b.b) === onlyBk) : prop.books) : [];
  const onlyOpts = useMemo(() => (onlyBk ? bookMarketOptions(onlyBk, mk, d.props ?? [], d.alts ?? []) : []), [onlyBk, mk, d.props, d.alts]);
  if (!prop && !ladders.length && !allBk.length) return <Card t="Prices" className="prx"><Empty t={d.game ? (d.game.state === 'in' ? 'No live book price' : 'No price right now') : 'No upcoming game'}><p className="sm">{d.game?.state === 'in' ? 'Use the line and price boxes above to add a live bet.' : d.game?.state === 'pre' ? 'DraftKings, Unibet, Bovada and Polymarket are checked every few minutes.' : 'Closing lines stay on the chart.'}</p></Empty></Card>;
  const g = d.game ? { id: d.game.id, start: d.game.start } : null, base = { ...prop, m: mk, line, g: d.game?.id }, L = (s: 'over' | 'under', b: any): Leg => propLeg(l, base, P, g!, s, { b: b.b, l: b.l, a: s === 'over' ? b.o : b.u }), series = prop ? [...new Set((h.d ?? []).map((x) => x.b))].map((b) => { const bk = prop.books.find((x: any) => x.b === b), p = h.d!.filter((x) => x.b === b).map((x) => [x.ts, x.l] as [number, number]); return { name: b, c: COL[b] ?? 'var(--ink3)', dash: DS[b], p: [...p, [Date.now(), bk?.l ?? p.at(-1)![1]] as [number, number]] }; }) : [], moves = series.some((s) => s.p.some((x) => x[1] !== s.p[0][1]));
  const R = g && (fLadders.length || fBooks.length) ? [...new Set<number>([...fLadders.flatMap((a: Ladder) => a.r.map((r) => r[0])), ...fBooks.filter((b: Main) => b.o != null || b.u != null).map((b: Main) => b.l)])].sort((a, b) => a - b).map((n) => ({ n, o: realPrices('over', n, fBooks, fLadders), u: realPrices('under', n, fBooks, fLadders) })) : [], v = vals(d.logs, l, mk).slice(-20), cellP = (s: 'over' | 'under', n: number, list: any[]) => (list.length ? <span className="ladder-p">{list.map((x, i) => <span key={x.b} className={i === 0 && list.length > 1 ? 'bestp' : undefined}><Price leg={propLeg(l, base, P, g!, s, { b: x.b, l: n, a: x.a })} /></span>)}</span> : <span className="dim">–</span>);
  const lastTs = Math.max(0, ...(prop ? prop.books : d.alts ?? []).map((b: any) => b.ts || 0));
  return <Card t="Prices" className="noflip prc" r={lastTs > 0 ? <span className="xs dim">{ago(lastTs)}</span> : null}>
    <div className="bkdd-tabs" style={{ padding: '0 12px 10px', margin: 0, borderBottom: '1px solid var(--ln2)' }} role="tablist" aria-label="Filter prices by provider">
      <button type="button" role="tab" aria-selected={!onlyBk} onClick={() => setOnlyBk('')}>All</button>
      {allBk.map((b) => <button key={b} type="button" role="tab" aria-selected={onlyBk === b} title={b} aria-label={b} onClick={() => setOnlyBk(b)}><Book b={b} iconOnly s={14} /></button>)}
    </div>
    {onlyBk ? <div className="bkdd-list" style={{ maxHeight: 360, padding: '8px 12px' }}>
      {!onlyOpts.length ? <p className="sm dim" style={{ padding: '12px 2px' }}>{onlyBk} has no priced options up for {P.name} right now.</p> : onlyOpts.map((grp) => (
        <div key={grp.m} className="bkdd-grp">
          <div className="bkdd-gh xs"><b>{marketName(l, grp.m)}</b><span className="dim">{grp.rows.length} {grp.rows.length === 1 ? 'line' : 'lines'}</span></div>
          <div className="bkdd-h xs dim"><span>Line</span><span className="r">Over</span><span className="r">Under</span></div>
          {grp.rows.map((r) => (
            <div key={r.ln} className={`bkdd-r${grp.m === mk && r.ln === line ? ' cur' : ''}`}>
              <span className="b">{r.ln}</span>
              <div className="r">{r.o != null ? <button type="button" className="pr pr-sm" onClick={() => onJump(grp.m, r.ln, 'over', r.o!)}>{odds(r.o)}</button> : <span className="dim">–</span>}</div>
              <div className="r">{r.u != null ? <button type="button" className="pr pr-sm" onClick={() => onJump(grp.m, r.ln, 'under', r.u!)}>{odds(r.u)}</button> : <span className="dim">–</span>}</div>
            </div>
          ))}
        </div>
      ))}
    </div> : <>
      {prop && fPropBooks.length > 0 && <><table className="tight"><thead><tr><th>Book</th><th>Line</th><th>Over</th><th>Under</th></tr></thead><tbody>{fPropBooks.map((b: any) => <tr key={b.b}><td><button type="button" className="bkdd-bkbtn" title={`Show all ${b.b} options`} onClick={() => setOnlyBk(normBook(b.b))}><Book b={b.b} name s={15} /></button></td><td><button onClick={() => setLine(b.l)} title="Use this line"><b>{b.l}</b></button>{b.l0 != null && b.l0 !== b.l && <span className={`xs ${b.l > b.l0 ? 'good' : 'bad'}`}> {b.l > b.l0 ? '▲' : '▼'} {b.l0}</span>}</td><td>{b.o != null ? <Price leg={{ ...L('over', b), book: null }} /> : <span className="xs dim" title="This feed gives the line without a price">line only</span>}</td><td>{b.u != null ? <Price leg={{ ...L('under', b), book: null }} /> : '–'}</td></tr>)}</tbody></table>
        <div className="pad" style={{ borderTop: '1px solid var(--ln2)' }}><div className="kv2 sm"><span>Fair chance of over {prop.line}</span><span>{pct(prop.mkt, 1)}</span>{prop.final != null && prop.mkt != null && <><span title="Corrected for how often overs priced like this have landed this season">Adjusted for past results</span><span>{pct(prop.final, 1)}</span></>}<span>Value, over / under</span><span><span className={(prop.over?.ev ?? -1) > 0 ? 'good' : ''}>{spct(prop.over?.ev)}</span> / <span className={(prop.under?.ev ?? -1) > 0 ? 'good' : ''}>{spct(prop.under?.ev)}</span></span></div></div></>}
      {R.length > 0 && <div className="tw alt" ref={box} style={{ maxHeight: moves ? 190 : 250 }}><table className="tight"><thead><tr><th>Every line</th><th title="How often he went over this line">Last {v.length}</th><th>Over</th><th>Under</th></tr></thead><tbody>{R.map(({ n, o, u }) => <tr key={n} data-on={n === line ? '' : undefined}><td><button className="b" onClick={() => setLine(n)} title="Use this line">{n}</button></td><td><Hit h={hit(v, n)} n={false} /></td><td>{cellP('over', n, o)}</td><td>{cellP('under', n, u)}</td></tr>)}</tbody></table></div>}
      {moves && <div className="pad" style={{ borderTop: '1px solid var(--ln2)' }}><Lines h={130} step s={series} fmt={(x) => num(x)} tf={(t) => new Date(t).toLocaleString([], { month: 'numeric', day: 'numeric', hour: 'numeric' })} /><div className="row wrap xs mut" style={{ marginTop: 6, gap: 14 }}>{series.map((s) => <span key={s.name} className="row" style={{ gap: 5 }}><i style={{ width: 14, height: 0, borderTop: `2px ${s.dash ? 'dashed' : 'solid'} ${s.c}` }} />{s.name}</span>)}</div></div>}
    </>}
  </Card>;
}
function Outcome({ v, line, prop, best, fair, so, model, d, l, f, mk, base }: any) {
  const F = facts({ d, l, f, mk, base, line, prop }), s = [...v].sort((a: number, b: number) => a - b), qt = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))], side = so ? 'under' : 'over', P = (x: number | null | undefined) => (x == null ? null : so ? 1 - x : x), h = hit(v, line), M: [string, number | null, string, string][] = [['Past results', h[2] ? h[so] / h[2] : null, 'var(--ac)', `${h[so]} of ${h[2]} games on the chart`], ['Market', P(line === prop?.line ? prop?.mkt ?? fair : fair), 'var(--ink2)', line === prop?.line ? 'The price with the book margin removed' : 'Estimated for this line from the books\' prices around it, margin removed'], ['Our model', line === prop?.line ? P(model) : null, 'var(--mid)', 'Closing lines have been more accurate than our model'], ['Price needs', best && best.l === line ? impliedProb(best.a) : null, 'var(--ink3)', 'Break-even at the best price']];
  return <Card t="What the numbers say" className="why"><div className="whyg">
    <div className="pad noflip">{F.length ? F.map(([x, t], i) => <div className="fact" key={i}><i className="dot" title={x > 0 ? 'Leans over' : x < 0 ? 'Leans under' : 'Neutral'} style={{ background: x > 0 ? 'var(--over)' : x < 0 ? 'var(--under)' : 'var(--push)' }} /><span>{t}</span></div>) : <p className="mut">Not enough games yet.</p>}</div>
    <aside><div className="noflip"><h3>Chance of the {side}</h3>{M.filter((x) => x[1] != null).map(([n, x, c, t]) => <div className="meter" key={n} title={t}><span className="mut">{n}</span><span className="bg"><i style={{ width: `${100 * x!}%`, background: c }} /></span><b className="r">{pct(x)}</b></div>)}</div>
      {v.length > 2 && <div className={so ? 'flip' : ''}><h3>Range of results</h3><Spread v={v} line={line} h={150} />{v.length > 7 && <p className="xs dim" style={{ marginTop: 8 }}>Middle half: {num(qt(0.25))} to {num(qt(0.75))}. Low {num(s[0])}, high {num(s.at(-1))}.</p>}</div>}</aside></div></Card>;
}
/** Plain statements built from the data on this page. Each one says which way it points. */
function facts({ d, l, f, mk, base, line, prop }: any): [number, string][] {
  const v10 = vals(f, l, mk).slice(-10), F: [number, string][] = [], sp = d.season, V = (a: Log[]) => vals(a, l, mk), cur = f.filter((g: Log) => g.sn === sp), add = (x: number, t: string) => F.push([x, t]);
  if (v10.length >= 5) { const h = hit(v10, line); add(h[0] - h[1], `Over ${line} in ${h[0]} of the last ${v10.length}, with a median of ${num(median(v10))}.`); }
  const dv = prop?.d ?? (d.dvp?.season?.[base] ? [d.dvp.season[base].r, d.dvp.season[base].d] : null);
  if (dv && dv[1] != null && d.opp) add(Math.abs(dv[1]) < 0.02 ? 0 : dv[1], `${team(l, d.opp).nick} give up ${Math.abs(dv[1] * 100).toFixed(0)}% ${dv[1] >= 0 ? 'more' : 'less'} here than ${d.dvp?.pos ?? 'these player'}s normally get.`);
  const pj = d.projs[mk]; if (pj) { const gap = (pj.mean - line) / Math.max(1, line); add(Math.abs(gap) < 0.03 ? 0 : gap, `Our projection is ${pj.mean}${pj.min ? ` in ${pj.min} minutes` : ''}. Closing lines have been the more accurate of the two.`); }
  if (l === 'NBA' && cur.length >= 8) { const m5 = mean(cur.slice(-5).map((g: Log) => g.s.min))!, ms = mean(cur.map((g: Log) => g.s.min))!; if (Math.abs(m5 - ms) >= 2) add(m5 - ms, `Playing ${num(m5)} minutes over the last five, against ${num(ms)} for the season.`); }
  if (l === 'NFL' && cur.length >= 5 && cur.at(-1)?.s.snapPct != null) { const m3 = mean(cur.slice(-3).map((g: Log) => g.s.snapPct ?? 0))!, ms = mean(cur.map((g: Log) => g.s.snapPct ?? 0))!; if (Math.abs(m3 - ms) >= 6) add(m3 - ms, `On the field for ${num(m3)}% of snaps in the last three, against ${num(ms)}% for the season.`); }
  d.mates.forEach((m: any, i: number) => { if (!m.inj || !/out|reserve|doubt/i.test(m.inj.status)) return; const w = V(f.filter((g: Log) => g.out.includes(i) && g.sn === sp)), o = V(f.filter((g: Log) => !g.out.includes(i) && !g.na.includes(i) && g.sn === sp)); if (w.length >= 3 && o.length >= 3) add(mean(w)! - mean(o)!, `${m.name} is ${/reserve/i.test(m.inj.status) ? 'on injured reserve' : m.inj.status.toLowerCase()}. Without them this season: ${num(mean(w))} in ${w.length} games. With them: ${num(mean(o))} in ${o.length}.`); });
  if (d.opp && l === 'NBA') { const w = V(f.filter((g: Log) => g.opp === d.opp)).slice(-6); if (w.length >= 2) add(mean(w)! - line, `Averages ${num(mean(w))} in ${w.length} recent games against ${team(l, d.opp).nick}.`); }
  if (l === 'NBA' && d.tonight?.rest === 0) { const b = V(f.filter((g: Log) => g.rest === 0)), o = V(f.filter((g: Log) => g.rest > 0)); if (b.length >= 4) add(mean(b)! - mean(o)!, `Second night of a back-to-back. Averages ${num(mean(b))} on those (${b.length} games), ${num(mean(o))} otherwise.`); }
  if (prop) { const b = prop.books.find((x: any) => x.l0 != null && x.l !== x.l0); if (b) add(b.l - b.l0, `${b.b} opened this at ${b.l0} and moved it to ${b.l}.`); }
  const w = d.game?.wx; if (w && w.wind >= 15 && /pass|cmp|rec|long|kpts|fgm/i.test(base)) add(-1, `Wind of ${w.wind} mph is forecast. Wind hurts passing and kicking.`);
  return F;
}
const AX: Record<string, string> = { pts: 'Points', reb: 'Rebounds', ast: 'Assists', tpm: 'Threes', stl: 'Steals', blk: 'Blocks', passYds: 'Pass yds', passTd: 'Pass TDs', cmp: 'Completions', int: 'Interceptions', rushYds: 'Rush yds', rushAtt: 'Carries', rec: 'Catches', recYds: 'Rec yds', atd: 'TDs', tgts: 'Targets' };
function Matchup({ d, l, base, gr, side }: any) {
  const n = l === 'NBA' ? 30 : 32, K = d.pctl && d.dvp ? Object.keys(d.pctl).filter((k) => AX[k] && d.dvp.season[k]) : [], f = (x: number) => (side === 'over' ? x : 100 - x), last = d.player.name.split(' ').slice(1).join(' ') || d.player.name, c = d.game?.odds?.close, me = d.home ? c?.spread : c?.spread == null ? null : -c.spread || 0;
  return <Card t={d.opp ? `Matchup vs ${team(l, d.opp).nick}` : 'Matchup'} className="mup" r={gr && <Grade g={gr} side={side} opp={d.opp} />}>{!d.opp ? <Empty t="No upcoming opponent" /> : <div style={{ padding: '8px 12px 12px' }}>
    {K.length >= 3 && <><Radar ax={K.map((k) => AX[k])} a={K.map((k) => d.pctl[k])} b={K.map((k) => Math.round((100 * (d.dvp.season[k].r - 1)) / (n - 1)))} an={last} bn={team(l, d.opp).nick} /><div className="row xs mut c" style={{ justifyContent: 'center', gap: 16, margin: '2px 0 8px' }}><span className="row" style={{ gap: 5 }}><i className="dot" style={{ background: 'var(--c1)' }} />{last}, among {d.dvp.pos}s</span><span className="row" style={{ gap: 5 }}><i className="dot" style={{ background: 'var(--mid)' }} />{d.opp} gives up</span></div></>}
    {gr && ([['To this position', gr.pos], ['Team defense', gr.team], [l === 'NBA' ? 'Pace' : 'Plays', gr.pace], [l === 'NBA' ? 'Shot locations' : 'Target areas', gr.fit]] as [string, number | null][]).filter((x) => x[1] != null).map(([t, v]) => <div className="meter noflip" key={t}><span className="mut">{t}</span><span className="bg"><i style={{ width: `${Math.max(3, f(v!))}%`, background: f(v!) >= 60 ? 'var(--over)' : f(v!) <= 40 ? 'var(--under)' : 'var(--mid)' }} /></span><b className="r">{f(v!)}</b></div>)}
    {c && <p className="xs dim" style={{ marginTop: 8 }}>{d.player.team} {spread(me)}, total {c.total ?? '–'}{c.total != null && me != null ? `, ${d.player.team} expected to score ${num((c.total - me) / 2)}` : ''}{d.game.wx?.temp != null ? `. ${d.game.wx.temp}°F, wind ${d.game.wx.wind} mph` : ''}.</p>}</div>}</Card>;
}
/** Shot types against the league, or against what the next opponent allows. */
function ShotTypes({ d, l }: any) {
  const z = d.zones, T = TY.map((t, i) => ({ t, m: z.t[i * 2], a: z.t[i * 2 + 1], lg: z.lg.t[i * 2] / z.lg.t[i * 2 + 1], o: z.opp ? z.opp.t[i * 2] / Math.max(1, z.opp.t[i * 2 + 1]) : null, rk: z.opp?.rk.t[i] })).filter((x) => x.a > 0).sort((x, y) => y.a - x.a), tot = T.reduce((q, x) => q + x.a, 0);
  return <Card t="Shot types" w="w12" className="noflip" r={<span className="xs dim">{seasonName(l, d.season)}</span>}>{T.length ? <><div style={{ padding: '2px 18px 14px' }}><TypeBar d={d} /></div><div className="tw"><table className="tight"><thead><tr><th>Type</th><th>Share</th><th>FG%</th><th>League</th>{z.opp && <><th>{d.opp} allows</th><th>{d.opp} rank</th></>}</tr></thead><tbody>{T.map((x) => <tr key={x.t}><td>{x.t}</td><td>{pct(x.a / tot)}</td><td><b>{pct(x.m / x.a)}</b></td><td className="mut">{pct(x.lg)}</td>{z.opp && <><td className="mut">{pct(x.o)}</td><td><RankChip r={x.rk} /></td></>}</tr>)}</tbody></table></div><div className="zfoot" style={{ justifyContent: 'flex-start' }}><span>{z.opp ? `Share of shots, then the ${team(l, d.opp).nick} rank against that type.` : 'Share of shots by type.'} From play-by-play.</span></div></> : <Empty t="No games yet" />}</Card>;
}
function Splits({ d, l, mk, base, line, so, q, set }: any) {
  const cur = d.logs.filter((x: Log) => x.sn === d.season), use = cur.length >= 10 ? cur : d.logs, allAvg = mean(vals(use, l, mk)), pos = d.dvp?.pos ?? 'position';
  const R: [string, Q][] = [['Home', { loc: 'h' }], ['Away', { loc: 'a' }], ['Favored', { sp: 'f' }], ['Underdog', { sp: 'u' }], ['Won', { res: 'w' }], ['Lost', { res: 'l' }], ...(l === 'NBA' ? ([['Back-to-back', { rest: '0' }], ['One day of rest', { rest: '1' }], ['Two or more days', { rest: '2' }]] as [string, Q][]) : []), [`Tough on ${pos}s`, { dv: 't' }], [`Average on ${pos}s`, { dv: 'm' }], [`Soft on ${pos}s`, { dv: 's' }]];
  return <Card t={`Splits, ${marketName(l, mk).toLowerCase()} ${so ? 'under' : 'over'} ${line}`} w="w6 fillh" r={<span className="xs dim">{cur.length >= 10 ? seasonName(l, d.season) : 'last three seasons'}</span>}><div className="tw"><table className="tight"><thead><tr><th>Split</th><th>Games</th><th>Average</th><th>Change</th><th>Hit rate</th></tr></thead><tbody>{R.map(([n, p]) => { const v = vals(use.filter((x: Log) => passes(x, { ...DEF, ...p }, l, base, d.ranks)), l, mk), a = mean(v), k = Object.keys(p)[0], on = q[k] === p[k]; return <tr key={n} className="h" style={on ? { background: 'var(--sf3)' } : undefined}><td><button className={on ? 'b' : ''} onClick={() => set({ [k]: on ? '' : p[k] })}>{n}</button></td><td className="mut">{v.length}</td><td><b>{num(a)}</b></td><td className={a == null || allAvg == null ? 'dim' : a > allAvg ? 'good' : 'bad'}>{a == null || allAvg == null ? '–' : sgn(a - allAvg)}</td><td><Hit2 v={v} line={line} so={so} /></td></tr>; })}</tbody></table></div></Card>;
}
const Hit2 = ({ v, line, so }: { v: number[]; line: number; so: number }) => { const h = hit(v, line); if (!h[2]) return <span className="dim">–</span>; const p = h[so] / h[2]; return <span className="heat noflip" style={{ minWidth: 78, ...tint(h[2] < 3 ? 0 : (p - 0.5) * 2) }}>{Math.round(100 * p)}% <span className="xs" style={{ opacity: 0.72 }}>{h[so]}/{h[2]}</span></span>; };
function SimilarCard({ d, l, mk, so }: any) {
  const v = d.similar.map((x: any) => ({ ...x, v: statValue(l, x.s, mk), cl: x.c[mk] ?? null })).filter((x: any) => x.v != null), w = v.filter((x: any) => x.cl != null), o = w.filter((x: any) => (so ? x.v < x.cl : x.v > x.cl)).length, df = mean(w.map((x: any) => x.v - x.cl));
  return <Card t={`Similar players${d.opp ? ` vs ${team(l, d.opp).nick}` : ''}`} w="w6 fillh" r={w.length >= 3 && <span className="sm"><b>{o}/{w.length}</b> <span className="mut">beat their line as {so ? 'unders' : 'overs'}</span> <b className={df! > 0 ? 'good' : 'bad'}>{sgn(df)}</b></span>}>{!d.opp ? <Empty t="No upcoming opponent" /> : !v.length ? <Empty t={`No similar players have faced ${team(l, d.opp).nick} yet`} /> : <div className="tw"><table className="tight"><thead><tr><th>Player</th><th>Match</th><th>Date</th><th>{l === 'NBA' ? 'Min' : 'Snap%'}</th><th>Line</th><th>Result</th><th>Against line</th></tr></thead><tbody>{v.slice(0, 12).map((x: any) => <tr key={x.g + x.id} className="h"><td><A to={pLink(x.id, mk)} className="row"><Face id={x.id} name={x.name} s={26} /><span className="b">{x.name}</span><span className="dim xs">{x.tm}</span></A></td><td className="mut">{x.sim}%</td><td className="dim">{day(x.t, { month: 'short', day: 'numeric' })}</td><td className="mut">{num(l === 'NBA' ? Math.round(x.s.min) : x.s.snapPct)}</td><td>{x.cl ?? '–'}</td><td><b>{x.v}</b></td><td>{x.cl != null ? <span className="heat noflip" style={tint(x.v === x.cl ? 0 : (x.v > x.cl) === !so ? 0.7 : -0.7)}>{sgn(x.v - x.cl)}</span> : '–'}</td></tr>)}</tbody></table></div>}</Card>;
}
function Mates({ d, l, mk, line, so }: any) {
  const f = d.logs.filter((g: Log) => g.sn === d.season && g.tm === d.player.team), S = (a: Log[]) => { const v = vals(a, l, mk); return { v, n: v.length, m: mean(v), min: mean(a.map((g) => (l === 'NBA' ? g.s.min : g.s.snapPct ?? 0))), u: mean(a.map((g) => g.u).filter((x: any) => x != null)) }; };
  return <Card t="With and without teammates" w="w6 fillh" r={<span className="xs dim">{seasonName(l, d.season)}</span>}>{!d.mates.some((m: any) => !m.x) ? <Empty t="No regular teammates to compare yet" /> : <div className="tw"><table className="tight"><thead><tr><th>Teammate</th><th>With</th><th>Without</th><th>Change</th>{l === 'NBA' && <><th>Min</th><th>Usage</th></>}<th>Hit without</th></tr></thead><tbody>{d.mates.map((m: any, i: number) => { if (m.x) return null; const w = S(f.filter((g: Log) => !g.out.includes(i) && !g.na.includes(i))), o = S(f.filter((g: Log) => g.out.includes(i))), ch = o.n && w.m != null ? o.m! - w.m : null; return <tr key={m.id} className="h"><td><A to={pLink(m.id)} className="row"><Face id={m.id} name={m.name} s={26} /><span className="b">{m.name}</span><Inj i={m.inj} /></A></td><td>{num(w.m)} <span className="xs dim">{w.n}g</span></td><td>{o.n ? <>{num(o.m)} <span className="xs dim">{o.n}g</span></> : <span className="dim">–</span>}</td><td><span className="heat noflip" style={tint(o.n >= 3 && w.m ? ch! / w.m / 0.4 : 0)}>{sgn(ch)}</span></td>{l === 'NBA' && <td className="mut">{o.n && w.min != null ? sgn(o.min! - w.min) : '–'}</td>}{l === 'NBA' && <td className="mut">{o.u != null && w.u != null ? sgn(o.u - w.u) : '–'}</td>}<td><Hit2 v={o.v} line={line} so={so} /></td></tr>; })}</tbody></table></div>}</Card>;
}
function Role({ d, l, mk, base, cur }: any) {
  const K = l === 'NBA' ? [['min', 'MIN'], ['usg', 'USG%'], ['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST'], ['fga', 'FGA'], ['tpa', '3PA']] : [['snapPct', 'SNAP%'], ['tshare', 'TGT%'], ['tgts', 'TGT'], ['recYds', 'REC YDS'], ['rushAtt', 'CAR'], ['rushYds', 'RUSH'], ['rzt', 'RZ TGT']], a = cur.slice(-20), Q = supportsPeriods(l, base) ? ['q1', 'q2', 'q3', 'q4'].map((k) => mean(vals(cur, l, `${k}.${base}`))) : [], top = Math.max(0.1, ...Q.map((x) => x ?? 0));
  const T: [string, number[], (n: number) => string][] = l === 'NBA' ? [['Minutes', a.map((x: Log) => x.s.min), (n) => String(Math.round(n))], ['Usage', a.map((x: Log) => x.u).filter((x: any) => x != null), (n) => `${Math.round(n)}%`]] : [['Share of snaps', a.map((x: Log) => x.s.snapPct ?? 0), (n) => `${Math.round(n)}%`], ...(d.player.pos !== 'QB' ? [['Targets', a.map((x: Log) => x.s.tgts ?? 0), (n: number) => String(n)] as [string, number[], (n: number) => string]] : [['Pass attempts', a.map((x: Log) => x.s.passAtt ?? 0), (n: number) => String(n)] as [string, number[], (n: number) => string]])];
  return <Card t="Role" w="w6 fillh" r={<span className="xs dim">{seasonName(l, d.season)}</span>}>
    <div style={{ display: 'grid', gridTemplateColumns: Q.some((x) => x != null) ? '1fr 1fr 1fr' : '1fr 1fr', borderBottom: '1px solid var(--ln2)' }}>{T.map(([n, v, fm]) => <div key={n} style={{ padding: '9px 4px 6px 14px', borderRight: '1px solid var(--ln2)', minWidth: 0 }}><span className="xs mut">{n}, last {v.length}</span><Trend v={v} fmt={fm} /></div>)}{Q.some((x) => x != null) && <div style={{ padding: '9px 14px 6px' }}><span className="xs mut">{marketName(l, base)} by quarter</span><div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 5, height: 54, alignItems: 'end' }}>{Q.map((x, i) => <div key={i} className="c" style={{ fontSize: 10.5 }}><b>{num(x)}</b><div style={{ height: Math.max(2, ((x ?? 0) / top) * 20), background: 'var(--ac)', borderRadius: 3 }} /><span className="dim">Q{i + 1}</span></div>)}</div></div>}</div>
    <div className="tw"><table className="tight"><thead><tr><th>{d.player.team}</th>{K.map((k) => <th key={k[0]}>{k[1]}</th>)}</tr></thead><tbody>{d.usage.slice(0, 12).map((u: any) => <tr key={u.id} className="h" style={u.id === d.player.id ? { background: 'var(--sf3)' } : undefined}><td><A to={pLink(u.id, mk)} className={u.id === d.player.id ? 'b' : ''}>{u.name}</A> <Inj i={u.inj} /></td>{K.map((k) => <td key={k[0]} className={u.id === d.player.id ? 'b' : 'mut'}>{num(u.v[k[0]])}</td>)}</tr>)}</tbody></table></div></Card>;
}
function Allows({ d, l }: any) {
  if (!d.opp) return null;
  const o = team(l, d.opp), n = l === 'NBA' ? 30 : 32, row = d.oppTeam, K = l === 'NBA' ? ['drtg', 'pace', 'oefg', 'otpp', 'otpm', 'opaint', 'oreba', 'oast', 'otov', 'ofta'] : ['opp', 'oypg', 'oepa', 'opass', 'orush', 'oypc', 'sacks', 'tk'];
  return <Card t={`${o.nick} defense overall`} w="w12" r={<span className="xs dim">rank 1 is best</span>}>{row && <div style={{ columns: 2, columnGap: 0, padding: '4px 0' }}>{K.map((k) => { const c = d.cols.find((x: any) => x.k === k); return c ? <div key={k} className="row sp" style={{ padding: '6px 14px', breakInside: 'avoid', gap: 6 }}><span className="mut el sm">{longName(c)}</span><span className="row" style={{ gap: 7 }}><b>{num(row.v[k], c.d ?? 1)}</b><Rk n={row.rank[k]} of={n} /></span></div> : null; })}</div>}</Card>;
}
function LogCard({ a, l, mk, line, so }: any) {
  const [n, setN] = useState(15); useEffect(() => setN(15), [mk]); const b = a.slice(0, n), K = NUMC(l).filter(([k]) => l === 'NBA' || a.some((g: Log) => g.s[k])), cl = a.some((g: Log) => g.c[mk]);
  return <Card t="Game log" w="w12" r={<span className="xs dim">{a.length} games match the filters</span>}><div className="tw"><table><thead><tr><th>Date</th><th style={{ textAlign: 'left' }}>Game</th><th>{marketName(l, mk, true)}</th>{cl && <th>Closed</th>}{K.map((k) => <th key={k[0]}>{k[1]}</th>)}{l === 'NBA' && <th>USG%</th>}</tr></thead><tbody>{b.map((g: Log) => { const v = statValue(l, g.s, mk), c = g.c[mk]?.[0]; return <tr key={g.g} className="h"><td className="dim">{day(g.t, { month: 'short', day: 'numeric', year: '2-digit' })}</td><td style={{ textAlign: 'left' }}><A to={gLink(g.g)} className="row" style={{ gap: 6 }}><Logo l={l} t={g.opp} s={18} />{g.h ? 'vs' : '@'} {g.opp} <span className="sm dim">{g.pf > g.pa ? 'W' : 'L'} {g.pf}-{g.pa}</span></A></td><td><span className="heat b noflip" style={tint(v == null || v === line ? 0 : (v > line) === !so ? 0.75 : -0.75)}>{v ?? '–'}</span></td>{cl && <td className={c == null || v == null ? 'dim' : 'mut'}>{c ?? '–'}</td>}{K.map((k) => <td key={k[0]}>{cell(g.s, k[0])}</td>)}{l === 'NBA' && <td className="mut">{num(g.u)}</td>}</tr>; })}</tbody></table></div>{a.length > n && <p className="c pad"><button className="btn" onClick={() => setN(n + 50)}>Show more</button></p>}</Card>;
}
