import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { backText, injTag, since } from '../../shared/inj.ts';
import { marketName, marketsFor, splitKey, statValue, type League } from '../../shared/markets.ts';
import { go, logo, mean, num, sgn, team, useApi, useMinute, useQuery } from '../lib.ts';
import { A, Card, Face, Grade, Inj, Load, Logo, pLink, Seg, tLink } from '../ui.tsx';

const short = (n: string) => n.replace(/^(\S)\S*\s/, '$1. ');
/** Both squads for the player on screen. While the next player loads, the last pair is kept so the list never blinks. */
function useSquads(id: string) {
  const { d } = useApi(`player/${id}`), last = useRef<{ me: any[]; opp: any[]; mt: string; ot: string | null } | null>(null);
  if (d) last.current = { me: d.squad.me, opp: d.squad.opp, mt: d.player.team, ot: d.opp };
  else if (last.current && !last.current.me.some((x) => x.id === id)) { const x = last.current; last.current = x.opp.some((y) => y.id === id) ? { me: x.opp, opp: x.me, mt: x.ot!, ot: x.mt } : null; }
  return last.current;
}

/** The player's teammates beside the page: first those with a price in this market, then everyone else on the roster. */
export function SideList({ l, id }: { l: League; id: string }) {
  const { d } = useApi(`board/${l}`), sq = useSquads(id), [q] = useQuery({ m: '', side: 'over' }), [tab, setTab] = useState<'me' | 'opp' | 'all'>('me'), [by, setBy] = useState<'game' | 'hit' | 'grade' | 'value'>('game'), box = useRef<HTMLDivElement>(null);
  // Picking someone from the other team makes that team "his team", so the list on screen stays the same.
  useEffect(() => setTab((x) => (x === 'opp' ? 'me' : x)), [id]);
  const own = new Set((d?.rows ?? []).filter((r: any) => r.p === id).map((r: any) => r.m)), mine = marketsFor(l).find((x) => own.has(x.key))?.key, m = q.m ? splitKey(q.m).base : mine ?? (l === 'NBA' ? 'pts' : 'recYds'), so = q.side === 'under' ? 1 : 0;
  const groups = useMemo<{ k: string; h?: [string, string]; a: { p: any; r?: any }[] }[]>(() => {
    if (!d) return []; const a = d.rows.filter((r: any) => r.m === m);
    if (tab !== 'all') { const s = (tab === 'me' ? sq?.me : sq?.opp) ?? [], by = new Map<string, any>(a.map((r: any) => [r.p, r])), on = s.filter((p) => by.has(p.id)).map((p) => ({ p, r: by.get(p.id) })).sort((x, y) => y.r.line - x.r.line), off = s.filter((p) => !by.has(p.id)).map((p) => ({ p }));
      return [{ k: 'on', h: [`${marketName(l, m)} prices up`, String(on.length)] as [string, string], a: on }, { k: 'off', h: [on.length ? 'Rest of the roster' : 'Roster', 'season average'] as [string, string], a: off }].filter((x) => x.a.length); }
    const hr = (r: any) => (r.l10?.[2] ? r.l10[so] / r.l10[2] : -1), gs = (r: any) => (r.gr ? (so ? 100 - r.gr.s : r.gr.s) : -1), ev = (r: any) => (so ? r.under : r.over)?.ev ?? -9, W = (r: any) => ({ p: d.players[r.p], r });
    if (by !== 'game') return [{ k: 'all', a: [...a].sort((x, y) => (by === 'hit' ? hr(y) - hr(x) : by === 'grade' ? gs(y) - gs(x) : ev(y) - ev(x))).map(W) }];
    return d.games.map((g: any) => ({ k: g.id, h: [`${g.away} @ ${g.home}`, new Date(g.start).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })], a: a.filter((r: any) => r.g === g.id).sort((x: any, y: any) => y.line - x.line).map(W) })).filter((x: any) => x.a.length);
  }, [d, m, by, so, tab, sq?.me, sq?.opp]);
  const flat = groups.flatMap((g) => g.a), at = flat.findIndex((x) => x.p.id === id), link = (x: any) => pLink(x.p.id, m, so ? 'side=under' : '');
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName) || !flat.length) return; const k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (k) { e.preventDefault(); go(link(flat[(at + k + flat.length) % flat.length])); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); });
  useEffect(() => { const b = box.current, x = b?.querySelector<HTMLElement>('[aria-current]'); if (b && x) { const t = x.offsetTop - b.offsetTop; if (t < b.scrollTop + 30 || t > b.scrollTop + b.clientHeight - 60) b.scrollTop = t - b.clientHeight / 2; } }, [id, d, m, by, tab]);
  const T = (t: string | null | undefined, n: string) => (t ? <span className="row" style={{ gap: 5, justifyContent: 'center' }}><img src={logo(l, t)} width={16} height={16} alt="" />{t}</span> : n);
  return <aside className="card plist" aria-label="Teammates"><div style={{ padding: '10px 12px', borderBottom: '1px solid var(--ln2)' }}><div className="row sp" style={{ marginBottom: 8 }}><b>{tab === 'me' ? 'Teammates' : tab === 'opp' ? 'Opponents' : marketName(l, m)}</b><span className="xs dim" title="Arrow keys step through the list"><kbd>←</kbd> <kbd>→</kbd></span></div>
    <Seg full label="Players shown" v={tab} on={setTab} o={[['me', T(sq?.mt, 'Team')], ...(sq?.ot ? [['opp', T(sq.ot, 'Opponent')] as const] : []), ['all', 'All games']]} />
    {tab === 'all' && <div style={{ marginTop: 8 }}><Seg full label="Sort players" v={by} on={setBy} o={[['game', 'Game'], ['hit', 'Hit'], ['grade', 'Grade'], ['value', 'Value']]} /></div>}</div>
    <div className="ls" ref={box}>{!d || (tab !== 'all' && !sq) ? <Load h={46} n={9} /> : !flat.length ? <div className="empty sm">{tab === 'all' ? 'No prices up for this market.' : 'No roster to show.'}</div> : groups.map(({ k, h, a }) => <div key={k}>{h && <div className="gh"><span>{h[0]}</span><span className="dim">{h[1]}</span></div>}{a.map((x) => { const r = x.r, p = x.p, hr = r?.l10?.[2] ? Math.round((100 * r.l10[so]) / r.l10[2]) : null, av = r ? null : p.v ? statValue(l, p.v, m) : null; return <A key={k + p.id} to={link(x)} aria-current={p.id === id ? 'true' : undefined} className={r ? '' : 'np'}><Face id={p.id} name={p.name} s={30} /><span className="gr"><span className="row" style={{ gap: 5, fontSize: 12.5, minWidth: 0 }}><span className="el b">{short(p.name)}</span><Inj i={p.inj} /></span><span className="xs dim">{tab === 'all' ? p.team : p.pos}{r ? ` · ${so ? 'U' : 'O'} ${r.line}` : ''}</span></span>{r ? <><span className={`sm b ${hr == null ? 'dim' : hr >= 60 ? 'good' : hr <= 40 ? 'bad' : 'mut'}`} title="Last 10 games">{hr == null ? '–' : `${hr}%`}</span><Grade g={r.gr} side={so ? 'under' : 'over'} opp={r.opp} /></> : <span className="sm mut" style={{ gridColumn: 'span 2', textAlign: 'right' }} title={av == null ? 'No games this season' : 'Season average'}>{num(av == null ? null : Math.round(av * 10) / 10)}</span>}</A>; })}</div>)}</div></aside>;
}

/** The same squads as a row of faces, for screens too narrow for a side list. */
export function FaceRow({ l, id, mk, so }: { l: League; id: string; mk: string; so: number }) {
  const sq = useSquads(id), [tab, setTab] = useState<'me' | 'opp'>('me'), box = useRef<HTMLDivElement>(null); useEffect(() => setTab('me'), [id]);
  useEffect(() => { const b = box.current, x = b?.querySelector<HTMLElement>('[aria-current]'); if (b && x) b.scrollLeft = x.offsetLeft - b.offsetLeft - b.clientWidth / 2 + x.offsetWidth / 2; }, [id, tab, !!sq]);
  if (!sq) return null;
  return <section className="card frow" aria-label="Teammates"><div className="row sp" style={{ padding: '9px 12px 0' }}><b>{tab === 'me' ? 'Teammates' : 'Opponents'}</b>{sq.ot && <Seg label="Players shown" v={tab} on={setTab} o={[['me', sq.mt], ['opp', sq.ot]]} />}</div>
    <div className="fr" ref={box}>{(tab === 'me' ? sq.me : sq.opp).map((p) => <A key={p.id} to={pLink(p.id, mk, so ? 'side=under' : '')} aria-current={p.id === id ? 'true' : undefined}><Face id={p.id} name={p.name} s={42} /><span className="xs b el">{p.name.split(' ').slice(1).join(' ') || p.name}</span><span className="row" style={{ gap: 4, height: 16 }}>{p.inj ? <Inj i={p.inj} /> : <span className="xs dim">{p.pos}</span>}</span></A>)}</div></section>;
}

/** Shown for each team before "Show all", regulars first. */
const FEW = 3;
/** Who is hurt on both sides, what is wrong, when it was reported and when they are expected back. It fills the height it is given and scrolls past that. */
export function Hurt({ d, l, mk, sans }: any) {
  useMinute(); const box = useRef<HTMLDivElement>(null), [high, setHigh] = useState(0), sides = [[d.player.team, d.hurt.me, true], ...(d.opp ? [[d.opp, d.hurt.opp, false]] : [])] as [string, any[], boolean][], n = sides.reduce((a, x) => a + Math.min(FEW, x[1].length), 0), rows = n * 72 + sides.length * 37;
  useEffect(() => { const o = new ResizeObserver((e) => setHigh(Math.round(e[0].contentRect.height))); if (box.current) o.observe(box.current); return () => o.disconnect(); }, []);
  // Space to spare first goes to more players, the longer list first. If there is still some left, every note is open; otherwise a tap opens one.
  const show = sides.map((x) => Math.min(FEW, x[1].length)); let left = Math.floor((high - rows) / 72);
  while (left > 0) { const i = sides.map((x, k) => [x[1].length - show[k], k]).sort((x, y) => y[0] - x[0])[0]; if (!i || i[0] <= 0) break; show[i[1]]++; left--; }
  const room = high > rows + (show.reduce((x, y) => x + y, 0) - n) * 72 + show.reduce((x, y) => x + y, 0) * 62;
  return <Card t="Injury report" className="noflip inj" r={<span className="xs dim">ESPN, every 10 minutes</span>}><div className="injl" ref={box} style={{ minHeight: Math.min(rows, 440) }}>{sides.map(([t, a, me], i) => <HurtSide key={t} few={show[i]} t={t} a={a} me={me} d={d} l={l} mk={mk} room={room} sans={sans} />)}</div>
    <p className="injf" title={`Reported is when ESPN last wrote about the player, not when the injury happened. Expected back is ESPN's estimate, and teams often change it.${l === 'NFL' ? ' Quarterbacks, backs, receivers, tight ends and kickers only.' : ''}`}>Reported is ESPN's latest update. Return dates are its estimates.<span className="hintn"> Tap a green or red number to see only the games without that player.</span></p></Card>;
}
function HurtSide({ few, t, a, me, d, l, mk, room, sans }: any) {
  const [all, setAll] = useState(false), T = team(l, t), big = (p: any) => (p.v && (l === 'NBA' ? p.v.min >= 12 : p.v.snapPct >= 25) ? 0 : 1), list = [...a].sort((x, y) => big(x) - big(y)), n = marketName(l, mk).toLowerCase(), last = d.player.name.split(' ').slice(1).join(' ') || d.player.name;
  const f = me ? d.logs.filter((g: any) => g.sn === d.season && g.tm === t) : [], V = (x: any[]) => x.map((g) => statValue(l, g.s, mk)).filter((v): v is number => v != null);
  return <section><div className="row sp injh"><A to={tLink(l, t)} className="row"><Logo l={l} t={t} s={20} /><b>{T.nick}</b></A>{a.length > few ? <button className="u xs mut" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${a.length}`}</button> : <span className="xs dim">{a.length ? `${a.length} listed` : 'nobody listed'}</span>}</div>
    {(all ? list : list.slice(0, few)).map((p: any) => { const i = d.mates.findIndex((m: any) => m.id === p.id), wo = i < 0 ? [] : V(f.filter((g: any) => g.out.includes(i))), wi = i < 0 ? [] : V(f.filter((g: any) => !g.out.includes(i) && !g.na.includes(i))), gap = wo.length >= 3 && wi.length >= 3 && p.id !== d.player.id && injTag(p.inj)?.t !== 'P' ? mean(wo)! - mean(wi)! : null; return <HurtRow key={p.id} w={gap == null ? null : sans(i)} p={p} l={l} mk={mk} room={room} gap={gap == null ? null : { by: gap, text: <>Without {p.name.split(' ').at(-1)}, {last} averages <b>{num(mean(wo))}</b> {n} in {wo.length} games.</> }} />; })}</section>;
}
function HurtRow({ p, l, mk, room, gap, w }: any) {
  const [on, set] = useState<boolean | null>(null), open = on ?? room, b = backText(l, p.inj), at = p.inj.date ? Date.parse(p.inj.date) : NaN, more = !!(p.inj.note || p.more || gap);
  return <article className="hurt"><A to={pLink(p.id, mk)}><Face id={p.id} name={p.name} s={34} /></A>
    <div className="hb1"><div className="row" style={{ gap: 7 }}><A to={pLink(p.id, mk)} className="b el">{p.name}</A><Inj i={p.inj} /><span className="xs dim">{p.pos}</span></div>
      <div className="sm el">{p.inj.part || 'Injury not given'}</div>
      <div className="xs mut"><span className={b?.soon ? 'good' : ''} title={p.inj.back ? `ESPN's date: ${p.inj.back.slice(0, 10)}` : ''}>{b ? (b.t === 'Not this season' ? 'Out for the season' : `Back ${b.t}`) : 'No return date'}</span><span className="dim"> · {Number.isNaN(at) ? 'no report date' : <time dateTime={p.inj.date} title={new Date(at).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}>reported {since(at)}</time>}</span></div>
      {open && <div className="hn sm mut">{p.inj.note ?? p.more}{on && p.inj.note && p.more ? ` ${p.more}` : ''}{gap && <p>{gap.text}</p>}</div>}</div>
    <div className="hr1">{gap && w && <button className={`wob ${gap.by >= 0 ? 'good' : 'bad'}`} aria-pressed={w.on} disabled={!w.on && !w.n} aria-label={`${sgn(gap.by)} without ${p.name}. ${w.on ? 'Showing only those games' : 'Show only those games'}`} title={w.on ? 'Click to count every game again' : w.n ? `Average changes by ${sgn(gap.by)} without ${p.name}. Click to show only ${w.n === 1 ? 'that game' : `those ${w.n} games`}` : 'No games left with your other filters'} onClick={w.flip}>{w.on && <Check size={13} strokeWidth={3} />}{sgn(gap.by)}</button>}{more && <button aria-expanded={open} aria-label={`${open ? 'Hide' : 'Show'} the report on ${p.name}`} onClick={() => set(!open)}><ChevronDown size={16} /></button>}</div></article>;
}
