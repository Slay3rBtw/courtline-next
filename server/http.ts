const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

export interface SourceHealth { ok: number; fail: number; lastOk: number | null; lastError: string | null }
export const health: Record<string, SourceHealth> = {};
export function note(src: string, err?: string) {
  const h = (health[src] ??= { ok: 0, fail: 0, lastOk: null, lastError: null });
  if (err) { h.fail++; h.lastError = err; } else { h.ok++; h.lastOk = Date.now(); }
}

export class NotFound extends Error {}

export async function getText(url: string, src: string, o: { timeout?: number; tries?: number } = {}): Promise<Response> {
  const tries = o.tries ?? 3;
  let last = '';
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, signal: AbortSignal.timeout(o.timeout ?? 20000) });
      if (r.status === 404) { note(src); throw new NotFound(url); }
      if (r.ok) { note(src); return r; }
      last = `HTTP ${r.status}`;
      if (r.status < 500 && r.status !== 429) break;
    } catch (e) {
      if (e instanceof NotFound) throw e;
      last = (e as Error).message;
    }
    await new Promise((s) => setTimeout(s, 500 * 2 ** i));
  }
  note(src, last);
  throw new Error(`${src}: ${last}`);
}
export const getJson = async <T = any>(url: string, src: string, o?: { timeout?: number; tries?: number }): Promise<T> =>
  (await getText(url, src, o)).json() as Promise<T>;

export async function pool<T, R>(items: T[], n: number, fn: (x: T, i: number) => Promise<R>): Promise<(R | null)[]> {
  const out: (R | null)[] = new Array(items.length).fill(null);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const k = i++;
      try { out[k] = await fn(items[k], k); } catch (e) { if (!(e instanceof NotFound)) console.warn('[pool]', (e as Error).message); }
    }
  }));
  return out;
}
