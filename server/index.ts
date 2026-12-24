import compression from 'compression';
import express from 'express';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { api } from './api.ts';
import { flush } from './admin.ts';
import { trends } from './analytics.ts';
import { ownerAccount, readSite } from './auth.ts';
import { cloudOn, connect, hold, push } from './cloud.ts';
import { start } from './jobs.ts';
import { onChange } from './store.ts';

const app = express(), port = Number(process.env.PORT || 3000), prod = process.env.NODE_ENV === 'production';
// Behind one proxy, as on every host that adds https, count visitors by their own address and not the proxy's.
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((_r, w, n) => { w.setHeader('X-Content-Type-Options', 'nosniff'); w.setHeader('Referrer-Policy', 'same-origin'); n(); });
app.use(compression());
app.use('/api', hold, api);
if (prod) {
  const dist = resolve('dist');
  if (!existsSync(dist)) throw new Error('Run "npm run build" first');
  app.use('/assets', express.static(`${dist}/assets`, { immutable: true, maxAge: '1y' }));
  app.use(express.static(dist));
  app.use((_r, w) => { w.setHeader('Cache-Control', 'no-cache'); w.sendFile(`${dist}/index.html`); });
} else {
  const { createServer } = await import('vite');
  app.use((await createServer({ server: { middlewareMode: true }, appType: 'spa' })).middlewares);
}
app.use((e: Error, _r: express.Request, w: express.Response, _n: express.NextFunction) => { console.error(e); if (!w.headersSent) w.status(500).json({ error: 'Something went wrong on the server' }); });
// Rebuild the heavy tables as soon as data changes, so no visitor waits for them.
let warm: NodeJS.Timeout | undefined;
onChange(() => { clearTimeout(warm); warm = setTimeout(() => { trends('NBA'); setImmediate(() => trends('NFL')); }, 250); });
await connect(readSite);
await ownerAccount();
if (cloudOn()) for (const s of ['SIGTERM', 'SIGINT'] as const) process.once(s, async () => { flush(); await push(); process.exit(0); });
app.listen(port, process.env.HOST || '0.0.0.0', (err?: Error) => { if (err) { console.error(err.message); process.exit(1); } console.log(`CourtLine PRO on http://localhost:${port}`); start().catch((e) => { console.error(e); process.exit(1); }); });
