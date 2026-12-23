import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { League } from '../shared/markets.ts';
import { stripGames } from '../shared/strip.ts';
import { day, settings, spread, team, time, useApi } from './lib.ts';
import { A, gLink, Logo } from './ui.tsx';

const SPEED = 34;
const dayName = (t: number) => { const k = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5); return k === 0 ? 'Today' : k === 1 ? 'Tomorrow' : day(t, { weekday: 'short', day: 'numeric' }); };

/**
 * The row's position. While it slides by itself the browser's compositor moves it, so busy pages cannot make it stutter.
 * The moment someone holds, drags or steps through it, the position is taken over by hand and handed back afterwards.
 */
class Slide {
  x = 0; w = 1; el: HTMLElement | null = null; private an: Animation | null = null; private raf = 0;
  get pos() { const t = this.an?.currentTime; return typeof t === 'number' ? ((t / 1000) * SPEED) % this.w : this.x; }
  /** Stop where it is. */
  hold() { cancelAnimationFrame(this.raf); if (this.an) { this.x = this.pos; this.put(this.x, true); this.an.cancel(); this.an = null; } }
  put(x: number, wrap: boolean) { this.x = wrap ? ((x % this.w) + this.w) % this.w : x; if (this.el) this.el.style.transform = `translate3d(${this.x - this.w}px,0,0)`; }
  run() {
    this.hold(); if (!this.el || this.w < 2) return; this.put(this.x, true);
    this.an = this.el.animate([{ transform: `translate3d(${-this.w}px,0,0)` }, { transform: 'translate3d(0,0,0)' }], { duration: (this.w / SPEED) * 1000, iterations: Infinity, easing: 'linear' });
    this.an.currentTime = (this.x / SPEED) * 1000;
  }
  /** Glide by a distance, slowing into place. */
  glide(dx: number, done: () => void, ms = 520) {
    this.hold(); const from = this.x, t0 = performance.now();
    const f = (now: number) => { const k = Math.min(1, Math.max(0, (now - t0) / ms)); this.put(from + dx * (1 - (1 - k) ** 3), true); if (k < 1) this.raf = requestAnimationFrame(f); else done(); };
    this.raf = requestAnimationFrame(f);
  }
}

/** Live and coming games in one slim row that slides sideways. Tap one to open its matchup. */
export function Strip({ l, at }: { l: League; at: string }) {
  const { d: raw } = useApi<any[]>(`upcoming/${l}`), still = settings.use().still, box = useRef<HTMLDivElement>(null), row = useRef<HTMLDivElement>(null), one = useRef<HTMLDivElement>(null), [n, setN] = useState(3), [min, tick] = useState(0);
  const s = useRef(new Slide()).current, m = useRef({ over: false, keys: false, down: null as null | number, from: 0, moved: false, glide: false, still, calm: false }).current;
  // Once a minute, so a game that has just finished or a new day changes the list without a reload.
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 60e3); return () => clearInterval(t); }, []);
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
  if (!d) return <div className="strip" />; if (!d.length) return null;
  const push = (dx: number) => { m.glide = true; s.glide(dx, () => { m.glide = false; go(); }); }, drop = () => { m.down = null; go(); };
  const item = (g: any, copy: number) => { const fav = g.sp == null ? null : g.sp <= 0 ? 'home' : 'away', on = g.state === 'in'; return <A key={g.id} to={gLink(g.id)} draggable={false} tabIndex={copy === 1 ? undefined : -1} aria-current={at === g.id ? 'page' : undefined} title={`${team(l, g.away).name} at ${team(l, g.home).name}`} onClick={(e) => { if (m.moved) e.preventDefault(); }}>{(['away', 'home'] as const).map((k) => <span key={k} className="t"><Logo l={l} t={g[k]} s={18} /><b>{g[k]}</b>{on ? <b className="sc">{k === 'home' ? g.hs : g.as}</b> : fav === k && <i>{spread(-Math.abs(g.sp))}</i>}</span>)}<span className={`tm${on ? ' on' : ''}`}>{on ? g.detail : `${dayName(g.start)} ${time(g.start)}`}</span></A>; };
  return <div className="strip" onPointerEnter={(e) => { if (e.pointerType === 'mouse') { m.over = true; if (!m.glide) s.hold(); } }} onPointerLeave={() => { m.over = false; go(); }} onFocus={(e) => { if (e.target.matches(':focus-visible')) { m.keys = true; m.glide = false; s.hold(); } }} onBlur={() => { m.keys = false; go(); }}><button className="ar" aria-label="Slide the games back" onClick={() => push(420)}><ChevronLeft size={17} /></button>
    <nav ref={box} aria-label="Live and upcoming games" onDragStart={(e) => e.preventDefault()} onScroll={(e) => { e.currentTarget.scrollLeft = 0; }} onWheel={(e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { s.hold(); s.put(s.x - e.deltaX, true); go(); } }} onPointerDown={(e) => { m.glide = false; s.hold(); m.down = e.clientX; m.from = s.x; m.moved = false; }} onPointerMove={(e) => { if (m.down == null) return; const k = e.clientX - m.down; if (Math.abs(k) > 6 && !m.moved) { m.moved = true; e.currentTarget.setPointerCapture(e.pointerId); } if (m.moved) s.put(m.from + k, true); }} onPointerUp={() => { drop(); setTimeout(() => { m.moved = false; }, 0); }} onPointerCancel={() => { m.moved = false; drop(); }}
      onFocusCapture={(e) => { const t = e.target as HTMLElement; if (!t.matches(':focus-visible')) return; m.keys = true; s.hold(); s.put(box.current!.clientWidth / 2 - t.offsetLeft - t.offsetWidth / 2 + s.w, false); }}>
      <div className="run" ref={row}>{Array.from({ length: n }, (_, c) => <div key={c} className="cp" ref={c === 0 ? one : undefined} aria-hidden={c === 1 ? undefined : true}>{d.map((g) => item(g, c))}</div>)}</div></nav>
    <button className="ar" aria-label="Slide the games on" onClick={() => push(-420)}><ChevronRight size={17} /></button><button className="ar pz" aria-label={still ? 'Let the games slide' : 'Stop the games sliding'} title={still ? 'Let the games slide' : 'Stop the games sliding'} onClick={() => settings.set((x) => ({ ...x, still: !x.still }))}>{still ? <Play size={14} /> : <Pause size={14} />}</button></div>;
}
