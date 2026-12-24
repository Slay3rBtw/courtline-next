import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { League } from '../shared/markets.ts';
import type { Leg } from '../shared/grade.ts';
import { lean } from '../shared/allow.ts';
import { backText, injTag, type Injury } from '../shared/inj.ts';
import { normBook } from '../shared/gameline.ts';
import { Wall } from './account.tsx';
import { dayName, face, field, go, legKey, LOCK, logo, odds, PREVIEW, slip, team, time, toggleLeg, ui, useApi } from './lib.ts';

export function A({ to, children, ...p }: { to: string; children: ReactNode } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  return <a href={PREVIEW ? '#preview' : to} {...p} onClick={(e) => { p.onClick?.(e); if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); go(to); }}>{children}</a>;
}
export const pLink = (id: string, m?: string, q = '') => `/player/${id.replace(':', '/')}${m || q ? `?${[m && `m=${m}`, q].filter(Boolean).join('&')}` : ''}`;
export const gLink = (id: string) => `/game/${id.replace(':', '/')}`;
export const tLink = (l: League, t: string) => `/team/${l}/${t}`;

export function Face({ id, name, s = 34 }: { id: string; name: string; s?: number }) {
  const [bad, set] = useState(false); useEffect(() => set(false), [id]);
  return <span className="face" style={{ width: s, height: s, fontSize: s * 0.38 }} aria-hidden>{bad ? name.split(' ').map((x) => x[0]).slice(0, 2).join('') : <img src={face(id)} alt="" loading="lazy" onError={() => set(true)} />}</span>;
}
export const Logo = ({ l, t, s = 24 }: { l: League; t: string; s?: number }) => { const x = team(l, t); return x.logo ? <img className="tl" src={logo(l, t)} width={s} height={s} alt="" loading="lazy" /> : null; };
/** The player's photo with no background, for team-coloured panels. Falls back to nothing when there is no photo. */
export function Cut({ id, w, h }: { id: string; w?: number; h?: number }) {
  const [bad, set] = useState(false); useEffect(() => set(false), [id]);
  return <img className="cut" src={bad ? 'data:,' : face(id, true)} alt="" style={{ width: w, height: h, visibility: bad ? 'hidden' : undefined }} onError={() => set(true)} />;
}
/** A share of 100 as a ring, with the number in the middle. */
export const Ring = ({ v, s = 92, c, children }: { v: number | null; s?: number; c?: string; children: ReactNode }) => { const r = s / 2 - 6, L = 2 * Math.PI * r; return <span className="ring" style={{ width: s, height: s }}><svg width={s} height={s} aria-hidden><circle cx={s / 2} cy={s / 2} r={r} fill="none" stroke="currentColor" strokeOpacity=".2" strokeWidth="8" />{v != null && v > 0 && <circle cx={s / 2} cy={s / 2} r={r} fill="none" stroke={c ?? 'var(--ac)'} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${Math.max(0.1, v * L - (v >= 1 ? 0 : 4))} ${L}`} transform={`rotate(-90 ${s / 2} ${s / 2})`} />}</svg><div>{children}</div></span>; };
export const Ghost = ({ l, t, style }: { l: League; t: string; style: React.CSSProperties }) => <img className="ghost" src={logo(l, t, true)} alt="" style={style} />;

/** A face ringed in the team colour with the team badge on it. */
export const TeamFace = ({ p, l, s = 34 }: { p: { id: string; name: string; team: string }; l: League; s?: number }) => <span className="pf" style={field(team(l, p.team))}><Face id={p.id} name={p.name} s={s} /><Logo l={l} t={p.team} s={Math.round(s * 0.46)} /></span>;

export function Seg<T extends string | number>({ v, on, o, label, full }: { v: T; on: (v: T) => void; o: readonly (readonly [T, ReactNode])[]; label: string; full?: boolean }) {
  return <div className={`seg${full ? ' full' : ''}`} role="group" aria-label={label}>{o.map(([k, n]) => <button key={k} aria-pressed={k === v} onClick={() => on(k)}>{n}</button>)}</div>;
}
export function Pop({ label, children, on, right, icon }: { label: ReactNode; children: ReactNode; on?: boolean; right?: boolean; icon?: ReactNode }) {
  const [open, set] = useState(false), r = useRef<HTMLDivElement>(null);
  /* Nudge the panel back when it would run off either side of the screen. */
  useLayoutEffect(() => { const e = open && r.current?.querySelector<HTMLElement>('.pn'); if (!e) return; const b = e.getBoundingClientRect(), w = document.documentElement.clientWidth - 10, dx = b.right > w ? w - b.right : b.left < 10 ? 10 - b.left : 0; if (dx) e.style.translate = `${dx}px 0`; }, [open]);
  useEffect(() => { if (!open) return; const f = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !r.current?.contains(e.target as Node)) set(false); }; addEventListener('pointerdown', f); addEventListener('keydown', f); return () => { removeEventListener('pointerdown', f); removeEventListener('keydown', f); }; }, [open]);
  return <div className="pop" ref={r}><button className={`btn${on ? ' on' : ''}`} aria-expanded={open} onClick={() => set(!open)}>{icon}{label}<ChevronDown size={14} className="dim" /></button>{open && <div className={`pn${right ? ' rt' : ''}`}>{children}</div>}</div>;
}
/** Dropdown with tick boxes. The value is a comma list, so it can live in the address bar. */
export function Multi({ all, v, on, o }: { all: string; v: string; on: (v: string) => void; o: { k: string; n: ReactNode; s?: string; c?: ReactNode }[] }) {
  const a = v ? v.split(',') : [], one = o.find((x) => x.k === a[0]), nm = one?.s ?? (typeof one?.n === 'string' ? one.n : a[0]);
  return <Pop on={a.length > 0} label={!a.length ? all : a.length === 1 ? nm : `${nm} +${a.length - 1}`}><button className="op" role="menuitemcheckbox" aria-checked={!a.length} onClick={() => on('')}><span className="ck"><Check size={11} strokeWidth={3.5} /></span>{all}</button>{o.map((x) => <button key={x.k} className="op" role="menuitemcheckbox" aria-checked={a.includes(x.k)} onClick={() => on((a.includes(x.k) ? a.filter((y) => y !== x.k) : [...a, x.k]).join(','))}><span className="ck"><Check size={11} strokeWidth={3.5} /></span><span className="gr">{x.n}</span>{x.c != null && <span className="dim sm">{x.c}</span>}</button>)}</Pop>;
}
/** The games menu. Games sit under their day, and a day's own tick selects or clears all of it. */
export function GamePick({ l, v, on, games }: { l: League; v: string; on: (v: string) => void; games: { id: string; start: number; home: string; away: string }[] }) {
  const a = v ? v.split(',') : [], by = new Map<string, typeof games>(); for (const g of [...games].sort((x, y) => x.start - y.start)) { const k = dayName(g.start, true); (by.get(k) ?? by.set(k, []).get(k)!).push(g); }
  const full = [...by].filter(([, x]) => x.every((g) => a.includes(g.id))), loose = games.filter((g) => a.includes(g.id) && !full.some(([, x]) => x.includes(g))), nm = [...full.map(([k]) => k), ...loose.map((g) => `${g.away} @ ${g.home}`)];
  const put = (ids: string[], add: boolean) => { const s = new Set(a.filter((x) => !ids.includes(x))); if (add) ids.forEach((x) => s.add(x)); on([...s].join(',')); }, Ck = () => <span className="ck"><Check size={11} strokeWidth={3.5} /></span>;
  return <Pop on={a.length > 0} label={!nm.length ? 'All games' : nm.length < 3 ? nm.join(', ') : `${nm[0]} +${nm.length - 1}`}><button className="op" role="menuitemcheckbox" aria-checked={!a.length} onClick={() => on('')}><Ck />All games</button>
    {[...by].map(([k, x]) => { const n = x.filter((g) => a.includes(g.id)).length, st = n === x.length ? true : n ? 'mixed' : false; return <div key={k} role="group" aria-label={k}><button className="op dayop" role="menuitemcheckbox" aria-checked={st} onClick={() => put(x.map((g) => g.id), st !== true)}><Ck /><b className="gr">{k}</b><span className="dim sm">{x.length} {x.length === 1 ? 'game' : 'games'}</span></button>
      {x.map((g) => <button key={g.id} className="op sub1" role="menuitemcheckbox" aria-checked={a.includes(g.id)} onClick={() => put([g.id], !a.includes(g.id))}><Ck /><span className="gr row"><Logo l={l} t={g.away} s={18} />{g.away} <i className="at">@</i><Logo l={l} t={g.home} s={18} />{g.home}</span><span className="dim sm">{time(g.start)}</span></button>)}</div>; })}</Pop>;
}
export const Switch = ({ on, set, children, title }: { on: boolean; set: (v: boolean) => void; children: ReactNode; title?: string }) => <button className="sw" aria-pressed={on} title={title} onClick={() => set(!on)}><i />{children}</button>;
/** Keeps the selected item of a scrolling row in view. */
export function useReveal(k: string) { const r = useRef<HTMLDivElement>(null); useEffect(() => { const e = r.current, x = e?.querySelector<HTMLElement>('[aria-pressed=true]'); if (e && x) e.scrollLeft = x.offsetLeft - e.offsetLeft - (e.clientWidth - x.offsetWidth) / 2; }, [k]); return r; }
export const Chip = ({ on, children, ...p }: { on: boolean; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) => <button className="chip" aria-pressed={on} {...p}>{children}</button>;
export const BK: Record<string, string> = { DraftKings: 'DK', Unibet: 'UNI', Bovada: 'BOV', Polymarket: 'PM', 'Consensus (nflverse)': 'AVG' };
const BC: Record<string, [string, string]> = { DraftKings: ['#0f1c06', '#61b510'], Unibet: ['#147b45', '#fff'], Bovada: ['#c8102e', '#fff'], Polymarket: ['#2e5cff', '#fff'] };
function BookMark({ b, s = 16 }: { b: string; s?: number }) {
  const nb = normBook(b);
  if (nb === 'DraftKings') return <svg width={s} height={s} viewBox="0 0 20 20" aria-hidden style={{ display: 'block', flex: 'none' }}><rect width="20" height="20" rx="5" fill="#0d1a04" /><path d="M4 13.5 5.4 7l3.1 2.7L10 6l1.5 3.7L14.6 7 16 13.5H4Z" fill="#61b510" /><rect x="4" y="14.5" width="12" height="1.8" rx=".9" fill="#9de026" /></svg>;
  if (nb === 'Unibet') return <svg width={s} height={s} viewBox="0 0 20 20" aria-hidden style={{ display: 'block', flex: 'none' }}><rect width="20" height="20" rx="5" fill="#147b45" /><circle cx="7.2" cy="7.2" r="2.2" fill="#fff" /><circle cx="12.8" cy="7.2" r="2.2" fill="#7cf04e" /><circle cx="7.2" cy="12.8" r="2.2" fill="#7cf04e" /><circle cx="12.8" cy="12.8" r="2.2" fill="#fff" /></svg>;
  if (nb === 'Bovada') return <svg width={s} height={s} viewBox="0 0 20 20" aria-hidden style={{ display: 'block', flex: 'none' }}><rect width="20" height="20" rx="5" fill="#c8102e" /><path d="M10 3.2 16.8 10 10 16.8 3.2 10 10 3.2Z" fill="#fff" fillOpacity=".2" /><path d="M6.8 5.5h4.2a2.5 2.5 0 0 1 1.7 4.3A2.7 2.7 0 0 1 11.4 14.5H6.8V5.5Zm2.1 1.8v1.9h1.8a1 1 0 0 0 0-1.9H8.9Zm0 3.5v2h2.2a1 1 0 0 0 0-2H8.9Z" fill="#fff" /></svg>;
  if (nb === 'Polymarket') return <svg width={s} height={s} viewBox="0 0 20 20" aria-hidden style={{ display: 'block', flex: 'none' }}><rect width="20" height="20" rx="5" fill="#2e5cff" /><path d="M5.5 6.2 10 8.8l4.5-2.6v2.6L10 11.4 5.5 8.8V6.2Z" fill="#fff" /><path d="M5.5 11.2 10 13.8l4.5-2.6v2.6L10 16.4 5.5 13.8v-2.6Z" fill="#a8c2ff" /></svg>;
  return <span className="bk-init" style={{ width: s, height: s, fontSize: Math.max(8, Math.round(s * 0.45)) }}>{(BK[nb] ?? nb).slice(0, 2)}</span>;
}
export const Book = ({ b, name, iconOnly, s = 16 }: { b: string; name?: boolean; iconOnly?: boolean; s?: number }) => {
  const nb = normBook(b);
  return <span className={`bk${name ? ' bkn' : iconOnly ? ' bki' : ''}`} title={nb} style={BC[nb] ? ({ '--bc': BC[nb][0], '--bi': BC[nb][1] } as React.CSSProperties) : undefined}>
    <BookMark b={nb} s={s} />
    {name ? <span>{nb}</span> : !iconOnly ? <span>{BK[nb] ?? nb}</span> : null}
  </span>;
};
export const BookStack = ({ books, onClick, active }: { books: string[]; onClick?: (e: React.MouseEvent) => void; active?: boolean }) => {
  const uniq = [...new Set(books.map(normBook))];
  const inner = <><span className="bkst-i">{uniq.map((b) => <BookMark key={b} b={b} s={15} />)}</span><span className="bkst-n">{uniq.length} {uniq.length === 1 ? 'book' : 'books'}</span></>;
  return onClick ? <button type="button" className="bkst" aria-expanded={active} title={`Compare all ${uniq.length} books: ${uniq.join(', ')}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClick(e); }}>{inner}</button> : <span className="bkst" title={uniq.join(', ')}>{inner}</span>;
};

/** A price you can tap to add to your slip. */
export function Price({ leg, show = 'price' }: { leg: Leg; show?: 'price' | 'line' }) {
  const on = slip.use().some((x) => legKey(x) === legKey(leg));
  return <button className="pr" aria-pressed={on} aria-label={`${on ? 'Remove' : 'Add'} ${leg.label} ${leg.sub}${leg.book ? ` at ${leg.book}` : ''}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleLeg(leg); if (!on && innerWidth > 1500) ui.set({ open: true }); }}>
    {show === 'line' && leg.line != null && <span className="dim">{leg.side === 'over' ? 'O' : leg.side === 'under' ? 'U' : ''} {leg.line}</span>}<span>{odds(leg.odds)}</span>{leg.book && <Book b={leg.book} iconOnly s={14} />}
  </button>;
}
/** Diverging tint: the hit colour above zero, the miss colour below it, neutral at zero. x runs from -1 to 1. */
export const tint = (x: number | null): React.CSSProperties => (x == null || Math.abs(x) < 0.04 ? {} : { background: `color-mix(in srgb, var(--${x > 0 ? 'over' : 'under'}) ${Math.round(Math.min(1, Math.abs(x)) * 58)}%, var(--sf2))` });
export function Hit({ h, side = 'over', n = true }: { h: [number, number, number] | null; side?: 'over' | 'under'; n?: boolean }) {
  if (!h || !h[2]) return <span className="dim">–</span>;
  const x = side === 'over' ? h[0] : h[1], p = x / h[2], lean = (h[0] - h[1]) / h[2];
  return <span className="heat" style={tint(h[2] < 3 ? 0 : lean)} title={`${x} of ${h[2]} ${side}`}>{Math.round(100 * p)}%{n && <span className="xs dim" style={{ color: 'inherit', opacity: 0.7 }}> {x}/{h[2]}</span>}</span>;
}
/** Defense rank. 1 gives up the least (leans under), 30 or 32 the most (leans over). */
export const Def = ({ d, l }: { d: [number, number | null] | null; l: League }) => { if (!d) return <span className="dim">–</span>; const n = l === 'NBA' ? 30 : 32; return <span className="heat" style={tint(((d[0] - 1) / (n - 1)) * 2 - 1)} title={d[1] == null ? '' : `Players at this position score ${d[1] >= 0 ? '+' : ''}${Math.round(d[1] * 100)}% against them, compared with their own averages`}>{d[0]}</span>; };
export const MARK = { 1: ['Favorable', 'fav', 'M9 5.6v6.8M5.6 9h6.8'], 0: ['Neutral', 'neu', 'M5.2 9.7c1.3-1.9 2.6-1.9 3.8-.7s2.5 1.2 3.8-.7'], [-1]: ['Unfavorable', 'unf', 'M9 5.200v4.500M9 12.500v.1'] } as const;
/** The badge beside a rank: a plus, a wave or an exclamation mark, so it never rests on color alone. */
export const Badge = ({ x, s = 22 }: { x: -1 | 0 | 1; s?: number }) => { const [t, c, d] = MARK[x]; return <svg className={`bdg ${c}`} width={s} height={s} viewBox="0 0 18 18" role="img" aria-label={t}><path className="p" d="M9 1.3 16.4 6.7 13.9 15.300H4.100L1.6 6.700Z" /><path className="g" d={d} /></svg>; };
/** A filled rank out of the league, where 1 allows the least. Green suits the side being looked at, red goes against it. */
export const RankChip = ({ r, of = 30, so = 1, t }: { r: number | null | undefined; of?: number; so?: 1 | -1; t?: string }) => { const x = lean(r, of); return x == null ? <span className="dim">–</span> : <span className={`rkc ${MARK[(x * so || 0) as -1 | 0 | 1][1]}`} title={`${r} of ${of}, where 1 allows the least${t ? `. ${t}` : ''}`}><b>{r}</b>/{of}</span>; };
/** League rank where 1 is best. */
export const Rk = ({ n, of }: { n: number | undefined; of: number }) => (n ? <span className="rk noflip" style={tint((1 - ((n - 1) / (of - 1)) * 2) * 0.9)}>{n}</span> : <span className="dim">–</span>);
/** Letter for a matchup score. 100 is the friendliest matchup for the side being looked at. */
export const LETTERS = ['F', 'D', 'D+', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+'] as const, CUTS = [12, 22, 30, 37, 45, 53, 60, 67, 74, 81, 89];
export const letter = (s: number) => LETTERS[CUTS.filter((x) => s >= x).length];
/* C is an ordinary matchup, so it stays neutral and only the good and bad ones carry colour. */
const gcol = (s: number) => (s >= 74 ? '#2ed188' : s >= 53 ? '#9be3bd' : s >= 30 ? '#cdd6e6' : s >= 12 ? '#ffb08a' : '#ff8086');
export function Grade({ g, side = 'over', opp, big }: { g: any; side?: 'over' | 'under'; opp?: string | null; big?: boolean }) {
  if (!g) return <span className="dim">–</span>;
  const f = (x: number | null) => (x == null ? null : side === 'over' ? x : 100 - x), s = f(g.s)!, R: [string, number | null][] = [['Allowed to this position', f(g.pos)], ['Team defense on this stat', f(g.team)], ['Pace', f(g.pace)], ['Where they shoot or get the ball', f(g.fit)]];
  return <span className="gd" style={{ '--gc': gcol(s), ...(big ? { fontSize: 27, height: 54, minWidth: 62, borderRadius: 15 } : {}) } as React.CSSProperties} aria-label={`Matchup grade ${letter(s)}`} onPointerMove={(e) => tip(e, <><b>{letter(s)} matchup for the {side}{opp ? ` vs ${opp}` : ''}</b>{R.filter((x) => x[1] != null).map(([n, v]) => <KV key={n} k={n} v={`${v}/100`} />)}<p className="xs dim" style={{ marginTop: 6 }}>Describes the opponent only. It ignores the price.</p></>)} onPointerLeave={() => tip(null)}>{letter(s)}</span>;
}
/** Board cells: a coloured tile, with the gap around it drawn by the style sheet. */
export const HitTd = ({ h, side, n }: { h: [number, number, number] | null; side: 'over' | 'under'; n?: boolean }) => { if (!h?.[2]) return <td className="ht dim">–</td>; const x = side === 'over' ? h[0] : h[1], p = x / h[2]; return <td className="ht noflip" style={tint(h[2] < 3 ? 0 : (p - 0.5) * 2)}>{Math.round(100 * p)}%{n && <small>{x}/{h[2]}</small>}</td>; };
export const RankTd = ({ r, n, side, title, inv }: { r: number | null | undefined; n: number; side: 'over' | 'under'; title?: string; inv?: boolean }) => (r == null ? <td className="ht dim">–</td> : <td className="ht noflip" title={title} style={tint((((r - 1) / (n - 1)) * 2 - 1) * ((side === 'over') !== !!inv ? 1 : -1))}>{r}</td>);
/** Q, D, OUT, IR and so on beside a name. The full wording, body part and return date are in the tooltip. */
export function Inj({ i, full, l }: { i: Injury | null | undefined; full?: boolean; l?: League }) {
  const t = injTag(i); if (!t) return null; const b = backText(l ?? i!.l ?? 'NBA', i);
  return <span className={`tag ij ${t.out ? 'out' : 'q'}`} title={[t.name, i!.part, b && `expected back ${b.t}`].filter(Boolean).join(' · ')} aria-label={t.name}>{full ? t.name : t.t}</span>;
}

/** The same tag when all we have is the player's id. */
export function InjOf({ id }: { id: string }) { const { d } = useApi<Record<string, Injury>>(`tags/${id.slice(0, 3)}`); return <Inj i={d?.[id]} />; }

export const Card = ({ t, r, w = '', children, className = '' }: { t: ReactNode; r?: ReactNode; w?: string; children: ReactNode; className?: string }) => <section className={`card ${w} ${className}`}><div className="t"><h2>{t}</h2>{r}</div>{children}</section>;
export const Load = ({ h = 320, n = 1 }: { h?: number; n?: number }) => <div className="stack" aria-busy="true" aria-label="Loading">{Array.from({ length: n }, (_, i) => <div key={i} className="sk" style={{ height: h }} />)}</div>;
export const Empty = ({ t, children }: { t: string; children?: ReactNode }) => <div className="empty"><h3>{t}</h3>{children}</div>;
export const Fail = ({ e, retry }: { e: string; retry: () => void }) => e.startsWith(LOCK) ? <Wall e={e} /> : <div className="card"><Empty t="This page could not load"><p>{e}. Nothing has been filled in to cover the gap.</p><p style={{ marginTop: 14 }}><button className="btn" onClick={retry}>Try again</button></p></Empty></div>;

/* one shared tooltip */
let put: (x: { x: number; y: number; n: ReactNode } | null) => void = () => {};
export const tip = (e: { clientX: number; clientY: number } | null, n?: ReactNode) => put(e ? { x: e.clientX, y: e.clientY, n } : null);
export function TipLayer() {
  const [s, set] = useState<{ x: number; y: number; n: ReactNode } | null>(null); put = set;
  if (!s) return null;
  const right = s.x > innerWidth - 290, low = s.y > innerHeight - 210;
  return <div className="tip" role="tooltip" style={{ left: right ? undefined : s.x + 14, right: right ? innerWidth - s.x + 14 : undefined, top: low ? undefined : s.y + 14, bottom: low ? innerHeight - s.y + 14 : undefined }}>{s.n}</div>;
}
export const KV = ({ k, v }: { k: ReactNode; v: ReactNode }) => <div className="kv"><span>{k}</span><span>{v}</span></div>;
/** Sortable table header cell. */
export const Th = ({ k, s, on, children, title, left }: { k: string; s: string; on: (k: string) => void; children: ReactNode; title?: string; left?: boolean }) => { const d = s.startsWith('-'), a = s.replace('-', '') === k; return <th title={title} aria-sort={a ? (d ? 'descending' : 'ascending') : undefined} style={left ? { textAlign: 'left' } : undefined}><button onClick={() => on(a && d ? k : a ? `-${k}` : `-${k}`)}>{children}{a ? (d ? ' ↓' : ' ↑') : ''}</button></th>; };
