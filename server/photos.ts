/**
 * Stadium photos from Wikimedia Commons, kept here after the first download. Wikimedia turns away a browser that asks for thirty at
 * once, so this side asks for one at a time and waits when told to.
 */
import { mkdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Request, Response } from 'express';
import { note } from './http.ts';
import { ARENAS } from '../shared/arenas.ts';

const DIR = resolve('data/cache'), SIZES = ['500', '1280'], mem = new Map<string, Promise<Buffer | null>>(), rest = (ms: number) => new Promise((r) => setTimeout(r, ms));
let line: Promise<unknown> = Promise.resolve();
const isPic = (b: Buffer) => b.length > 2000 && ((b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x89 && b[1] === 0x50) || b.toString('latin1', 8, 12) === 'WEBP');
const kind = (b: Buffer) => (b[0] === 0xff ? 'image/jpeg' : b[0] === 0x89 ? 'image/png' : 'image/webp');
async function ask(url: string): Promise<Buffer | null> {
  for (let i = 0; i < 6; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; stadium photos)' }, signal: AbortSignal.timeout(25e3) }).catch(() => null);
    if (r?.ok) { const b = Buffer.from(await r.arrayBuffer()); note('Wikimedia'); await rest(120); return isPic(b) ? b : null; }
    if (r && r.status !== 429 && r.status < 500) { note('Wikimedia', `HTTP ${r.status}`); return null; }
    await rest(Math.min(20, Number(r?.headers.get('retry-after')) || 2 * (i + 1)) * 1000);
  }
  note('Wikimedia', 'No answer after six tries'); return null;
}
/** One photo in one of two widths. A failed download is forgotten, so the next request tries again. */
export function photo(venue: string, w: string): Promise<Buffer | null> {
  const p = ARENAS[venue]?.pic; if (!p || !SIZES.includes(w)) return Promise.resolve(null);
  const k = `${venue.replace(/\W+/g, '-').toLowerCase()}-${w}`, had = mem.get(k); if (had) return had;
  const get = async () => {
    const file = `${DIR}/stadium-${k}`, kept = await readFile(file).catch(() => null); if (kept && isPic(kept)) return kept;
    const turn = line.then(() => ask(p[0].replace('/1280px-', `/${w}px-`))); line = turn.catch(() => null);
    const b = await turn; if (b) { try { mkdirSync(DIR, { recursive: true }); await writeFile(file, b); } catch { /* A read-only disk still leaves the copy in memory. */ } } return b;
  };
  const v = get().catch(() => null).then((b) => { if (!b) mem.delete(k); return b; }); mem.set(k, v); return v;
}
export async function sendPhoto(r: Request, w: Response) {
  const b = await photo(String(r.params.venue), String(r.params.w)); if (!b) { w.status(404).json({ error: 'No photo' }); return; }
  w.setHeader('Cache-Control', 'public, max-age=2592000'); w.type(kind(b)).send(b);
}
/** Fetches whatever is missing, small ones first, so the pages find them ready. */
export async function allPhotos() { for (const w of SIZES) for (const v of Object.keys(ARENAS)) if (ARENAS[v].pic) await photo(v, w); }
