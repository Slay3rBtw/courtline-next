/** A small label that names whatever the pointer or the keyboard is on: icon buttons, and anything with a title. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const bare = (e: Element) => !(e.textContent ?? '').trim() || e.matches('.ic, .find');
/** What to say about an element, or nothing. A button that already shows its name needs no label. */
const words = (e: Element) => e.getAttribute('title') || e.getAttribute('data-hint') || (e.matches('button, a, label, summary') && bare(e) ? e.getAttribute('aria-label') : null);
export function Hints() {
  const [s, set] = useState<{ t: string; r: DOMRect } | null>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let on: Element | null = null, timer = 0, shown = 0;
    // The browser would add its own late popup on top, so the title waits elsewhere while ours is up.
    const off = () => { clearTimeout(timer); const t = on?.getAttribute('data-hint'); if (on && t != null) { if (!on.hasAttribute('title')) on.setAttribute('title', t); on.removeAttribute('data-hint'); } if (on) shown = Date.now(); on = null; set(null); };
    const open = (e: Element, wait: number) => { const t = words(e); if (!t) return off(); if (on === e) return; off(); on = e; if (e.hasAttribute('title')) { e.setAttribute('data-hint', t); e.removeAttribute('title'); } timer = window.setTimeout(() => e.isConnected && set({ t, r: e.getBoundingClientRect() }), Date.now() - shown < 300 ? 0 : wait); };
    const find = (x: EventTarget | null) => { for (let e = x instanceof Element ? x : null; e && e !== document.body; e = e.parentElement) if (words(e)) return e; return null; };
    const over = (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; const x = find(e.target); if (x) open(x, 120); else if (on) off(); };
    const focus = (e: FocusEvent) => { const x = e.target as Element; if (x.matches?.(':focus-visible') && x.matches('button, a') && bare(x)) open(x, 0); }, key = (e: KeyboardEvent) => e.key === 'Escape' && off(), leave = () => off();
    addEventListener('pointerover', over); addEventListener('focusin', focus); addEventListener('keydown', key); for (const k of ['pointerdown', 'focusout', 'blur', 'scroll'] as const) addEventListener(k, leave, true); document.documentElement.addEventListener('pointerleave', leave);
    return () => { off(); removeEventListener('pointerover', over); removeEventListener('focusin', focus); removeEventListener('keydown', key); for (const k of ['pointerdown', 'focusout', 'blur', 'scroll'] as const) removeEventListener(k, leave, true); document.documentElement.removeEventListener('pointerleave', leave); };
  }, []);
  // Under the element, or above it when there is no room, and never past the edge of the screen.
  useLayoutEffect(() => { const b = box.current; if (!s || !b) return; const w = b.offsetWidth, h = b.offsetHeight, low = s.r.bottom + h + 14 > innerHeight; b.style.left = `${Math.max(8, Math.min(document.documentElement.clientWidth - w - 8, s.r.left + s.r.width / 2 - w / 2))}px`; b.style.top = `${low ? s.r.top - h - 8 : s.r.bottom + 8}px`; b.style.visibility = 'visible'; }, [s]);
  return s && <div className="hint" ref={box} role="tooltip" key={s.t + s.r.left}>{s.t}</div>;
}
