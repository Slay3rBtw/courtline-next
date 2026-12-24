import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const file = resolve(process.env.DB_FILE || 'data/courtline.db');
mkdirSync(dirname(file), { recursive: true });
export const db = new DatabaseSync(file);
db.exec(`
PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS teams(league TEXT, abbr TEXT, eid TEXT, j TEXT, PRIMARY KEY(league,abbr));
CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY, league TEXT, name TEXT, pos TEXT, team TEXT, j TEXT, inj TEXT, seen INT);
CREATE TABLE IF NOT EXISTS games(id TEXT PRIMARY KEY, league TEXT, season INT, stype INT, week INT, start INT, state TEXT, home TEXT, away TEXT, hs INT, aws INT, odds TEXT, j TEXT, stats INT DEFAULT 0, props INT DEFAULT 0);
CREATE INDEX IF NOT EXISTS g_start ON games(league,start);
CREATE TABLE IF NOT EXISTS pg(game TEXT, player TEXT, team TEXT, opp TEXT, home INT, s TEXT, PRIMARY KEY(game,player)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS pg_player ON pg(player);
CREATE TABLE IF NOT EXISTS shots(game TEXT, player TEXT, d TEXT, PRIMARY KEY(game,player)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS shots_player ON shots(player);
CREATE TABLE IF NOT EXISTS asts(game TEXT, player TEXT, d TEXT, PRIMARY KEY(game,player)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS asts_player ON asts(player);
CREATE TABLE IF NOT EXISTS lines(game TEXT, player TEXT, market TEXT, book TEXT, line REAL, o INT, u INT, l0 REAL, o0 INT, u0 INT, ts INT, PRIMARY KEY(game,player,market,book)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS lines_player ON lines(player);
CREATE TABLE IF NOT EXISTS hist(game TEXT, player TEXT, market TEXT, book TEXT, ts INT, line REAL, o INT, u INT, PRIMARY KEY(game,player,market,book,ts)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS alts(game TEXT, player TEXT, book TEXT, j TEXT, ts INT, PRIMARY KEY(game,player,book)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS gl(game TEXT, book TEXT, j TEXT, ts INT, PRIMARY KEY(game,book)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS flow(game TEXT PRIMARY KEY, j TEXT) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS ngs(season INT, player TEXT, kind TEXT, j TEXT, PRIMARY KEY(season,player,kind)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT, ts INT);
`);
export const kvGet = <T>(k: string): T | null => {
  const r = db.prepare('SELECT v FROM kv WHERE k=?').get(k) as { v: string } | undefined;
  return r ? (JSON.parse(r.v) as T) : null;
};
export const kvSet = (k: string, v: unknown) => db.prepare('INSERT OR REPLACE INTO kv VALUES(?,?,?)').run(k, JSON.stringify(v), Date.now());
// Versions before 1.1 read Bovada's made-threes line as points. Drop what was stored; the next refresh fills it in again.
if (!kvGet('fix.bovadaThrees')) {
  db.exec("DELETE FROM lines WHERE book='Bovada' AND market LIKE '%pts'; DELETE FROM hist WHERE book='Bovada' AND market LIKE '%pts'; DELETE FROM alts WHERE book='Bovada'");
  kvSet('fix.bovadaThrees', 1);
}
let lastId = 0;
/** A number no other copy of the site will hand out, so rows made on two servers never collide. Later ones are always higher. */
export const newId = () => (lastId = Math.max(lastId + 1, Date.now() * 1000 + Math.floor(Math.random() * 1000)));
export function tx<T>(fn: () => T): T {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}
