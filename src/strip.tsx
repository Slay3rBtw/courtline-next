import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { League } from '../shared/markets.ts';
import { stripGames } from '../shared/strip.ts';
import { dayName, settings, spread, team, time, useApi } from './lib.ts';
import { A, gLink, Logo } from './ui.tsx';

const SPEED = 34;
/** The row fades out over its first pixels, so a game at rest starts just past them. */
const EDGE = 26;

/**
 * The row's position. The browser's compositor moves it, both while it slides by itself and when an arrow is pressed, so a
 * busy page cannot make it stutter. The moment someone holds or drags it, the position is taken over by hand.
 *
 * `x` runs from 0 to one copy's width `w`, and the row sits at `x - w`. The copies on screen reach at least two widths to
 * the left, which leaves room for one full width of travel either way.
 */
class Slide {
  x = 0; w = 1; el: HTMLElement | null = null; private an: Animation | null = null;
  /** The glide under way: a critically damped spring from `a` away, starting at `v` pixels a second. */
  private g: { a: number; v: number; to: number } | null = null;
  private now() { const t = this.an?.currentTime; return typeof t === 'number' ? t / 1000 : 0; }
  private wrap(x: number) { return ((x % this.w) + this.w) % this.w; }
  get pos() { return this.g ? this.wrap(this.g.to + spring(this.g.a, this.g.v, this.now()).x) : this.an ? this.wrap(this.now() * SPEED) : this.x; }
  /** Where it will come to rest: its target while gliding, and otherwise where it is. */
  get rest() { return this.g ? this.g.to : this.pos; }
  /** Stop where it is. */
  hold() { if (!this.an) return; const x = this.pos, a = this.an; this.an = null; this.g = null; this.put(x, true); a.onfinish = null; a.cancel(); }
  put(x: number, wrap: boolean) { this.x = wrap ? this.wrap(x) : x; if (this.el) this.el.style.transform = `translate3d(${this.x - this.w}px,0,0)`; }
  run() {
    this.hold(); if (!this.el || this.w < 2) return; this.put(this.x, true);
    this.an = this.el.animate([{ transform: `translate3d(${-this.w}px,0,0)` }, { transform: 'translate3d(0,0,0)' }], { duration: (this.w / SPEED) * 1000, iterations: Infinity, easing: 'linear' });
    this.an.currentTime = (this.x / SPEED) * 1000;
  }
  /** Glide to rest `to`, keeping whatever speed it already has, so quick presses add up to one smooth move. A whole lap looks like no move, so laps drop out. */
  glide(to: number, done: () => void, jump = false) {
    if (!this.el || this.w < 2) return done();
    const g = this.g, s = g ? spring(g.a, g.v, this.now()) : null, from = g ? g.to + s!.x : this.pos, v = s?.v ?? 0, all = to - from, d = Math.abs(all) > this.w ? all % this.w : all, x = this.wrap(from);
    this.hold(); if (jump) { this.put(x + d, true); return done(); }
    const base = d > 0 ? x - 2 * this.w : x - this.w, end = base + d, f = Array.from({ length: 49 }, (_, i) => ({ transform: `translate3d(${Math.max(-2 * this.w, Math.min(0, end + (i === 48 ? 0 : spring(-d, v, (i / 48) * GLIDE).x)))}px,0,0)` }));
    this.g = { a: -d, v, to: x + d }; const a = this.an = this.el.animate(f, { duration: GLIDE * 1000, easing: 'linear', fill: 'forwards' });
    a.onfinish = () => { if (this.an === a) { this.hold(); done(); } };
  }
}
const GLIDE = 0.85, STIFF = 8.5;
/** How far from rest, and how fast, `t` seconds after starting `a` away at speed `v`. */
export const spring = (a: number, v: number, t: number) => { const b = v + STIFF * a, e = Math.exp(-STIFF * t); return { x: (a + b * t) * e, v: (b - STIFF * (a + b * t)) * e }; };

/** Live and coming games in one slim row that slides sideways. Tap one to open its matchup. */
export function Strip({ l, at }: { l: League; at: string }) {
  const { d: raw } = useApi<any[]>(`upcoming/${l}`), still = settings.use().still, box = useRef<HTMLDivElement>(null), row = useRef<HTMLDivElement>(null), one = useRef<HTMLDivElement>(null), [n, setN] = useState(3), [min, tick] = useState(0);
  const s = useRef(new Slide()).current, m = useRef({ over: false, keys: false, down: null as null | number, from: 0, moved: false, glide: false, still, calm: false, rep: 0 }).current;
  // Once a minute, so a game that has just finished or a new day changes the list without a reload.
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 60e3); return () => { clearInterval(t); clearTimeout(m.rep); clearInterval(m.rep); }; }, []);
  const d = useMemo(() => (raw ? stripGames(raw) : null), [raw, min]);
  const go = () => { if (m.over || m.keys || m.down != null || m.glide) return; if (m.still || m.calm) s.hold(); else s.run(); }; m.still = still;
  /* Enough copies to fill any screen, plus one to slide in from the left and one for keyboard users stepping through. */
  useEffect(() => {
    const e = one.current, b = box.current; if (!e || !b) return; s.el = row.current; const q = matchMedia('(prefers-reduced-motion:reduce)');
    const size = () => { const w = e.getBoundingClientRect().width; setN(Math.ceil(b.clientWidth / Math.max(1, w)) + 2); if (Math.abs(w - s.w) > 0.01) { const x = s.pos; s.hold(); s.w = Math.max(1, w); s.put(x, !m.keys); go(); } }, calm = () => { m.calm = q.matches; go(); };
    size(); calm(); const o = new ResizeObserver(size); o.observe(e); o.observe(b); q.addEventListener('change', calm);
    return () => { o.disconnect(); q.removeEventListener('change', calm); s.hold(); s.w = 1; };
  }, [!!d?.length, l]);
  useEffect(() => { if (still) s.hold(); else go(); }, [still]);
  const stop = () => { clearTimeout(m.rep); clearInterval(m.rep); };
  if (!d) return <div className="strip" />; if (!d.length) return null;
  /* One press moves on by as many whole games as fit in about 420 pixels, and stops with a game at the left edge. */
  const push = (dir: 1 | -1) => {
    const room = Math.min(420, box.current!.clientWidth * 0.8), at = s.w - (((s.rest % s.w) + s.w) % s.w) + EDGE, left = one.current!.getBoundingClientRect().left, edges = [...one.current!.children].map((e) => e.getBoundingClientRect().left - left), all = [-1, 0, 1, 2].flatMap((k) => edges.map((x) => x + k * s.w));
    const next = dir < 0 ? all.filter((x) => x > at + 8 && x <= at + room).at(-1) ?? all.find((x) => x > at + 8)! : all.find((x) => x < at - 8 && x >= at - room) ?? all.filter((x) => x < at - 8).at(-1)!;
    m.glide = true; s.glide(s.rest + at - next, () => { m.glide = false; go(); }, m.calm);
  };
  /* Hold an arrow to keep going. A press from the keyboard comes in as a click without a pointer. */
  const arrow = (dir: 1 | -1) => ({ onPointerDown: (e: React.PointerEvent) => { if (e.button) return; e.stopPropagation(); push(dir); clearInterval(m.rep); m.rep = window.setTimeout(() => { m.rep = window.setInterval(() => push(dir), 260); }, 380); }, onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop, onClick: (e: React.MouseEvent) => { if (!e.detail) push(dir); } });
  const drop = () => { m.down = null; go(); };
  const item = (g: any, copy: number) => { const fav = g.sp == null ? null : g.sp <= 0 ? 'home' : 'away', on = g.state === 'in'; return <A key={g.id} to={gLink(g.id)} draggable={false} tabIndex={copy === 1 ? undefined : -1} aria-current={at === g.id ? 'page' : undefined} title={`${team(l, g.away).name} @ ${team(l, g.home).name}`} onClick={(e) => { if (m.moved) e.preventDefault(); }}>{(['away', 'home'] as const).map((k) => <span key={k} className="t">{k === 'home' && <i className="at">@</i>}<Logo l={l} t={g[k]} s={18} /><b>{g[k]}</b>{on ? <b className="sc">{k === 'home' ? g.hs : g.as}</b> : fav === k && <i>{spread(-Math.abs(g.sp))}</i>}</span>)}<span className={`tm${on ? ' on' : ''}`}>{on ? g.detail : `${dayName(g.start)} ${time(g.start)}`}</span></A>; };
  return <div className="strip" onPointerEnter={(e) => { if (e.pointerType === 'mouse') { m.over = true; if (!m.glide) s.hold(); } }} onPointerLeave={() => { m.over = false; go(); }} onFocus={(e) => { if (e.target.matches(':focus-visible')) { m.keys = true; m.glide = false; s.hold(); } }} onBlur={() => { m.keys = false; go(); }}><button className="ar" aria-label="Slide the games back" {...arrow(1)}><ChevronLeft size={17} /></button>
    <nav ref={box} aria-label="Live and upcoming games" onDragStart={(e) => e.preventDefault()} onScroll={(e) => { e.currentTarget.scrollLeft = 0; }} onWheel={(e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { s.hold(); s.put(s.x - e.deltaX, true); go(); } }} onPointerDown={(e) => { m.glide = false; s.hold(); m.down = e.clientX; m.from = s.x; m.moved = false; }} onPointerMove={(e) => { if (m.down == null) return; const k = e.clientX - m.down; if (Math.abs(k) > 6 && !m.moved) { m.moved = true; e.currentTarget.setPointerCapture(e.pointerId); } if (m.moved) s.put(m.from + k, true); }} onPointerUp={() => { drop(); setTimeout(() => { m.moved = false; }, 0); }} onPointerCancel={() => { m.moved = false; drop(); }}
      onFocusCapture={(e) => { const t = e.target as HTMLElement; if (!t.matches(':focus-visible')) return; m.keys = true; s.hold(); s.put(box.current!.clientWidth / 2 - t.offsetLeft - t.offsetWidth / 2 + s.w, false); }}>
      <div className="run" ref={row}>{Array.from({ length: n }, (_, c) => <div key={c} className="cp" ref={c === 0 ? one : undefined} aria-hidden={c === 1 ? undefined : true}>{d.map((g) => item(g, c))}</div>)}</div></nav>
    <button className="ar" aria-label="Slide the games on" {...arrow(-1)}><ChevronRight size={17} /></button><button className="ar pz" aria-label={still ? 'Let the games slide' : 'Stop the games sliding'} title={still ? 'Let the games slide' : 'Stop the games sliding'} onClick={() => settings.set((x) => ({ ...x, still: !x.still }))}>{still ? <Play size={14} /> : <Pause size={14} />}</button></div>;
}
