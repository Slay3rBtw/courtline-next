/** A light Christmas touch: a string of lights, a hat on the logo and slow snow behind the page. Shows from 1 December to 6 January. */
import { settings } from './lib.ts';

export const inSeason = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);
export const useFestive = () => settings.use().xmas !== false && inSeason();
/* Fixed numbers, so the snow never jumps when the page redraws: left %, size, seconds to fall, head start, drift. */
const FLAKES = Array.from({ length: 22 }, (_, i) => [(i * 37 + 11) % 100, 3 + (i % 3), 19 + ((i * 7) % 15), (i * 5.3) % 30, ((i % 5) - 2) * 14]);
export const Hat = () => <g aria-hidden><path d="M2.6 5.4C3.4 1.2 6.4-1.8 10-2.2c1.7-.2 3 .8 3.6 2.2l-3-.2c.5 1.9.6 3.7.4 5.600z" fill="#e0434b" /><rect x="1.6" y="4.3" width="11" height="2.8" rx="1.4" fill="#fff" /><circle cx="13.7" cy=".7" r="1.7" fill="#fff" /></g>;
export function Lights() { return useFestive() ? <span className="lights" aria-hidden><i /><i /></span> : null; }
export function Snow() { return useFestive() ? <div className="snow" aria-hidden>{FLAKES.map(([x, s, t, d, w], i) => <i key={i} style={{ left: `${x}%`, width: s, height: s, animationDuration: `${t}s`, animationDelay: `-${d}s`, '--dx': `${w}px` } as React.CSSProperties} />)}</div> : null; }
