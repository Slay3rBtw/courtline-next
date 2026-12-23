import type { League } from './markets.ts';

export interface Injury { status: string; part?: string | null; note?: string | null; more?: string | null; back?: string | null; date?: string | null; fs?: string | null; l?: League }
export interface InjTag { t: string; name: string; out: boolean }

/**
 * The short tag beside a name. ESPN files every doubtful, questionable and probable NBA player under "Day-To-Day" and
 * writes the real word in the note, so that word is used when the note says it plainly.
 */
export function injTag(i: Injury | null | undefined): InjTag | null {
  if (!i?.status || /^active$/i.test(i.status)) return null;
  const s = i.status;
  if (/reserve/i.test(s) || /^(IR|PUP|NFI)/.test(i.fs ?? '')) return { t: /^PUP/.test(i.fs ?? '') ? 'PUP' : /^NFI/.test(i.fs ?? '') ? 'NFI' : 'IR', name: /^PUP/.test(i.fs ?? '') ? 'Physically unable to perform list' : /^NFI/.test(i.fs ?? '') ? 'Non-football injury list' : 'Injured reserve', out: true };
  if (/suspen/i.test(s)) return { t: 'SUSP', name: 'Suspended', out: true };
  if (/doubt/i.test(s)) return { t: 'D', name: 'Doubtful', out: true };
  if (/question/i.test(s)) return { t: 'Q', name: 'Questionable', out: false };
  if (/probable/i.test(s)) return { t: 'P', name: 'Probable', out: false };
  // A few are filed as Out while the same report calls them a game-time decision and the note says questionable.
  if (/day.to.day/i.test(s) || (/^out/i.test(s) && i.fs === 'GTD')) {
    const w = /\b(?:is|are|remains?|been|be|now)\b[^.;]{0,30}?\b(doubtful|questionable|probable)\b/i.exec(i.note ?? '')?.[1]?.toLowerCase();
    return w ? { t: w[0].toUpperCase(), name: w[0].toUpperCase() + w.slice(1), out: w === 'doubtful' } : /^out/i.test(s) ? { t: 'OUT', name: 'Out', out: true } : { t: 'DTD', name: 'Day-to-day', out: false };
  }
  if (/^out/i.test(s)) return { t: 'OUT', name: i.fs === 'OFS' ? 'Out for the season' : 'Out', out: true };
  return { t: s.slice(0, 4).toUpperCase(), name: s, out: true };
}

/** ESPN gives a date for everyone. A date past the end of the season means "not this season", so it is said that way. */
export function backText(l: League, i: Injury | null | undefined, now = Date.now()): { t: string; soon: boolean } | null {
  if (!i?.back) return null;
  const d = new Date(`${i.back.slice(0, 10)}T12:00:00`), n = new Date(now); if (Number.isNaN(+d)) return null;
  // The Super Bowl is the second Sunday of February; the NBA Finals end in June.
  const y = n.getMonth() >= 7 ? n.getFullYear() + 1 : n.getFullYear(), end = l === 'NFL' ? new Date(y, 1, 14) : new Date(y, 6, 1);
  if (d >= end) return { t: 'Not this season', soon: false };
  const days = Math.round((+d - new Date(n.getFullYear(), n.getMonth(), n.getDate(), 12).getTime()) / 864e5);
  return { t: d.toLocaleDateString([], { month: 'short', day: 'numeric', ...(d.getFullYear() !== n.getFullYear() ? { year: 'numeric' } : {}) }), soon: days <= 3 };
}

/** How long ago a report came out. After a week the date says more than the count. */
export const since = (t: number, now = Date.now()) => {
  const m = Math.floor((now - t) / 60e3), h = Math.floor(m / 60), n = (x: number, w: string) => `${x} ${w}${x === 1 ? '' : 's'} ago`;
  return m < 1 ? 'just now' : m < 60 ? n(m, 'minute') : h < 24 ? n(h, 'hour') : h < 168 ? n(Math.floor(h / 24), 'day') : new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });
};
