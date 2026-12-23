/** Sets a new password for an account, for when someone forgets theirs: npm run password -- name@example.com */
import { randomBytes } from 'node:crypto';
import { db } from '../server/db.ts';
import { cleanEmail, hashPw } from '../server/auth.ts';
const email = cleanEmail(process.argv[2]), u = email && (db.prepare('SELECT id FROM users WHERE email=?').get(email) as { id: number } | undefined);
if (!u) { console.error(email ? 'There is no account with that email.' : 'Usage: npm run password -- name@example.com'); process.exit(1); }
const pw = randomBytes(9).toString('base64url');
db.prepare('UPDATE users SET hash=? WHERE id=?').run(await hashPw(pw), u.id); db.prepare('DELETE FROM sessions WHERE user=?').run(u.id);
console.log(`New password: ${pw}\nThey can change it in Settings after logging in.`);
