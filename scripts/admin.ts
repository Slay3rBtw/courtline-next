/** Gives an existing account the admin area: npm run admin -- name@example.com. Add --remove to take it away. With no email it lists the admins. */
import { db } from '../server/db.ts';
import { cleanEmail } from '../server/auth.ts';
const [who, flag] = process.argv.slice(2), email = cleanEmail(who), all = () => (db.prepare("SELECT email FROM users WHERE role='admin' ORDER BY id").all() as { email: string }[]).map((x) => x.email);
if (!who) { console.log(`Admins: ${all().join(', ') || 'none yet'}`); process.exit(0); }
if (!email || !db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) { console.error('There is no account with that email. Sign up on the site with it first, then run this again.'); process.exit(1); }
if (flag === '--remove') { if (all().length < 2 && all()[0] === email) { console.error('This is the only admin. Make someone else an admin first.'); process.exit(1); } db.prepare('UPDATE users SET role=NULL WHERE email=?').run(email); console.log(`${email} is no longer an admin.`); process.exit(0); }
db.prepare("UPDATE users SET role='admin' WHERE email=?").run(email); console.log(`${email} is now an admin. Log in on the site and open Admin.`); process.exit(0);
