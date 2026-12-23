import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { League } from '../shared/markets.ts';
import type { Leg } from '../shared/grade.ts';
import { face, go, legKey, logo, odds, PREVIEW, slip, team, toggleLeg, ui } from './lib.ts';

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
export const Ghost = ({ l, t, style }: { l: League; t: string; style: React.CSSProperties }) => <img className="ghost" src={logo(l, t, true)} alt="" style={style} />;

export function Seg<T extends string | number>({ v, on, o, label }: { v: T; on: (v: T) => void; o: readonly (readonly [T, string])[]; label: string }) {
  return <div className="seg" role="group" aria-label={label}>{o.map(([k, n]) => <button key={k} aria-pressed={k === v} onClick={() => on(k)}>{n}</button>)}</div>;
}
/** Keeps the selected item of a scrolling row in view. */
export function useReveal(k: string) { const r = useRef<HTMLDivElement>(null); useEffect(() => { const e = r.current, x = e?.querySelector<HTMLElement>('[aria-pressed=true]'); if (e && x) e.scrollLeft = x.offsetLeft - e.offsetLeft - (e.clientWidth - x.offsetWidth) / 2; }, [k]); return r; }
export const Chip = ({ on, children, ...p }: { on: boolean; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) => <button className="chip" aria-pressed={on} {...p}>{children}</button>;
export const BK: Record<string, string> = { DraftKings: 'DK', Unibet: 'UNI', Bovada: 'BOV' };
export const Book = ({ b }: { b: string }) => <span className="bk" title={b}>{BK[b] ?? b}</span>;

/** A price you can tap to add to your slip. */
export function Price({ leg, show = 'price' }: { leg: Leg; show?: 'price' | 'line' }) {
  const on = slip.use().some((x) => legKey(x) === legKey(leg));
  return <button className="pr" aria-pressed={on} aria-label={`${on ? 'Remove' : 'Add'} ${leg.label} ${leg.sub}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleLeg(leg); if (!on && innerWidth > 1500) ui.set({ open: true }); }}>
    {show === 'line' && leg.line != null && <span className="dim">{leg.side === 'over' ? 'O' : leg.side === 'under' ? 'U' : ''} {leg.line}</span>}<span>{odds(leg.odds)}</span>{leg.book && <span className="dim">{BK[leg.book] ?? leg.book}</span>}
  </button>;
}
/** Diverging tint: blue leans over, orange leans under, neutral at zero. x runs from -1 to 1. */
export const tint = (x: number | null): React.CSSProperties => (x == null || Math.abs(x) < 0.04 ? {} : { background: `color-mix(in srgb, var(--${x > 0 ? 'over' : 'under'}) ${Math.round(Math.min(1, Math.abs(x)) * 46)}%, transparent)` });
export function Hit({ h, side = 'over', n = true }: { h: [number, number, number] | null; side?: 'over' | 'under'; n?: boolean }) {
  if (!h || !h[2]) return <span className="dim">–</span>;
  const x = side === 'over' ? h[0] : h[1], p = x / h[2], lean = (h[0] - h[1]) / h[2];
  return <span className="heat" style={tint(h[2] < 3 ? 0 : lean)} title={`${x} of ${h[2]} ${side}`}>{Math.round(100 * p)}%{n && <span className="xs dim" style={{ color: 'inherit', opacity: 0.7 }}> {x}/{h[2]}</span>}</span>;
}
/** Defense rank. 1 gives up the least (leans under), 30 or 32 the most (leans over). */
export const Def = ({ d, l }: { d: [number, number | null] | null; l: League }) => { if (!d) return <span className="dim">–</span>; const n = l === 'NBA' ? 30 : 32; return <span className="heat" style={tint(((d[0] - 1) / (n - 1)) * 2 - 1)} title={d[1] == null ? '' : `Players at this position score ${d[1] >= 0 ? '+' : ''}${Math.round(d[1] * 100)}% against them, compared with their own averages`}>{d[0]}</span>; };
export const Rk = ({ n, of }: { n: number | undefined; of: number }) => (n ? <span className={`rk ${n <= of / 6 ? 'hi' : n > of - of / 6 ? 'lo' : ''}`}>{n}</span> : <span className="dim">–</span>);
export function Inj({ i }: { i: { status: string; part?: string | null; note?: string | null } | null }) { return i ? <span className={`tag ${/out|reserve|suspen|doubt/i.test(i.status) ? 'out' : ''}`} title={i.note ?? i.part ?? ''}>{i.status === 'Injured Reserve' ? 'IR' : i.status}</span> : null; }

export const Load = ({ h = 320, n = 1 }: { h?: number; n?: number }) => <div className="stack" aria-busy="true" aria-label="Loading">{Array.from({ length: n }, (_, i) => <div key={i} className="sk" style={{ height: h }} />)}</div>;
export const Empty = ({ t, children }: { t: string; children?: ReactNode }) => <div className="empty"><h3>{t}</h3>{children}</div>;
export const Fail = ({ e, retry }: { e: string; retry: () => void }) => <div className="card"><Empty t="This page could not load"><p>{e}. Nothing has been filled in to cover the gap.</p><p style={{ marginTop: 14 }}><button className="btn" onClick={retry}>Try again</button></p></Empty></div>;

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
