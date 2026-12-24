import { Check, Lock, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { back, gate, go, LOCK, logout, refreshMe, refreshSite, send as ask, sign, site, useMe, usePath } from './lib.ts';
import { A, Card } from './ui.tsx';

const NAME: Record<string, string> = { player: 'player', team: 'team', game: 'game' };
const GETS = ['Every NBA and NFL prop, with every filter', 'All players, teams and matchups', 'Shot charts, trends, tools and odds from each book', 'Bets that are tracked and graded for you'];
const reason = (why: string, free: number) => (NAME[why] ? `You have opened your ${free} free ${NAME[why]}s for today` : why === 'bets' ? 'Track your bets with a free account' : why === 'board' ? 'See every prop with a free account' : 'This page needs a free account');

const VIA: Record<string, [string, ReactNode]> = {
  google: ['Google', <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden key="g"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" /><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" /><path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z" /><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" /></svg>],
  apple: ['Apple', <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden key="a"><path d="M16.37 12.63c-.03-2.6 2.12-3.85 2.22-3.91-1.21-1.77-3.09-2.01-3.76-2.04-1.6-.16-3.12.94-3.93.94-.81 0-2.06-.92-3.39-.89-1.74.03-3.35 1.01-4.25 2.57-1.81 3.14-.46 7.8 1.3 10.35.86 1.25 1.89 2.65 3.24 2.6 1.3-.05 1.79-.84 3.36-.84 1.57 0 2.01.84 3.39.81 1.4-.02 2.28-1.27 3.14-2.53.99-1.45 1.4-2.85 1.42-2.92-.03-.01-2.72-1.04-2.74-4.14zM13.79 5c.72-.87 1.2-2.08 1.07-3.28-1.03.04-2.28.69-3.02 1.55-.66.77-1.24 2-1.09 3.18 1.15.09 2.33-.58 3.04-1.45z" /></svg>],
  discord: ['Discord', <svg width="20" height="20" viewBox="0 0 24 24" fill="#8b95ff" aria-hidden key="d"><path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 2.9l-.6 1.3a18.3 18.3 0 0 0-5.6 0l-.6-1.3a19.7 19.7 0 0 0-4.900 1.500C.6 9-.2 13.500.2 18a19.900 19.900 0 0 0 6 3l1.300-2.100a13 13 0 0 1-2-1l.5-.4a14.200 14.200 0 0 0 12 0l.5.4a13 13 0 0 1-2 1l1.300 2.100a19.800 19.800 0 0 0 6-3c.5-5.200-.8-9.700-3.500-13.600zM8 15.300c-1.200 0-2.200-1.100-2.200-2.400S6.800 10.500 8 10.500s2.200 1.100 2.200 2.400-1 2.400-2.200 2.400zm8 0c-1.200 0-2.200-1.100-2.200-2.400s1-2.400 2.200-2.400 2.200 1.100 2.200 2.400-1 2.400-2.200 2.400z" /></svg>],
};
const WHY: Record<string, string> = { cancel: 'The sign-in was cancelled', stale: 'That took too long, or was opened in another browser. Try again', failed: 'The sign-in did not go through. Try again, or use your email and password', email: 'That account has no confirmed email address, so it cannot be used here', closed: 'New accounts are closed right now', suspended: 'This account is suspended. Use Help to ask why', taken: 'That login already belongs to another account here', off: 'That way of signing in is not set up', busy: 'Too many people are signing in right now. Try again in a minute', blocked: 'Popups are blocked. Allow popups for this site and try again' };
/** What went wrong on the way back from Google or Apple, if anything. */
const why = (path: string) => WHY[new URLSearchParams(path.split('?')[1] ?? '').get('e') ?? ''];
/** Opens the provider's sign-in URL in a popup so OAuth works inside embedded iframes. */
function useOAuth(onErr: (msg: string) => void, onDone?: (to?: string, link?: boolean) => void) {
  const [busy, setBusy] = useState(''), popupRef = useRef<Window | null>(null), pollRef = useRef<number | null>(null);
  const stop = () => { if (pollRef.current != null) { clearInterval(pollRef.current); pollRef.current = null; } popupRef.current = null; setBusy(''); };
  useEffect(() => {
    const onMsg = async (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      if (popupRef.current && e.source !== popupRef.current) return;
      const d = e.data;
      if (!d || (d.type !== 'OAUTH_AUTH_SUCCESS' && d.type !== 'OAUTH_AUTH_ERROR')) return;
      stop();
      if (d.type === 'OAUTH_AUTH_ERROR') { onErr(WHY[d.error] ?? WHY.failed); return; }
      await Promise.all([refreshMe(true), refreshSite()]);
      onDone?.(typeof d.to === 'string' ? d.to : undefined, !!d.link);
    };
    addEventListener('message', onMsg);
    return () => { removeEventListener('message', onMsg); stop(); };
  }, []);
  const start = async (p: string, q: string) => {
    if (busy) return;
    setBusy(p); onErr('');
    try {
      const r = await fetch(`/api/auth/via/${encodeURIComponent(p)}/url?${q}`, { credentials: 'include' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.url) { stop(); onErr(WHY[d.error] ?? WHY.failed); return; }
      const w = window.open(d.url, 'oauth_popup', 'width=520,height=660');
      if (!w) { stop(); onErr(WHY.blocked); return; }
      popupRef.current = w;
      pollRef.current = window.setInterval(() => {
        if (w.closed) { stop(); refreshMe(true); refreshSite(); }
      }, 500);
    } catch { stop(); onErr(WHY.failed); }
  };
  return { busy, start };
}
/** One button for each company the admin has set up. Opens a popup directly to the provider. */
function Ways({ onErr, onDone }: { onErr: (msg: string) => void; onDone?: (to?: string, link?: boolean) => void }) {
  const { via } = site.use(), path = usePath(), oa = useOAuth(onErr, onDone);
  if (!via.length) return null;
  const to = /^\/(login|signup)/.test(path) ? '/' : path;
  return <><div className="ways">{via.map((p) => <button key={p} type="button" className="btn" disabled={!!oa.busy} onClick={() => oa.start(p, `to=${encodeURIComponent(to)}`)}>{VIA[p][1]}{oa.busy === p ? 'Opening…' : `Continue with ${VIA[p][0]}`}</button>)}</div><p className="orl">or use your email</p></>;
}
export function AuthForm({ kind, swap, done, admin }: { kind: 'signup' | 'login'; swap?: () => void; done?: () => void; admin?: boolean }) {
  const { link } = site.use(), oops = why(usePath());
  const [v, set] = useState({ name: '', email: '', password: '' }), [err, setErr] = useState<{ error: string; field?: string } | null>(null), [busy, setBusy] = useState(false), up = kind === 'signup';
  useEffect(() => setErr(null), [kind]);
  const field = (k: 'name' | 'email' | 'password', n: string, type: string, auto: string, hint?: string) => <label className="fin" key={k}>{n}<input name={k} type={type} autoComplete={auto} required value={v[k]} minLength={k === 'password' && up ? 8 : undefined} aria-invalid={err?.field === k || undefined} onChange={(e) => set((x) => ({ ...x, [k]: e.target.value }))} />{hint && <small>{hint}</small>}</label>;
  return <form className="auth" onSubmit={async (e) => { e.preventDefault(); if (busy) return; setBusy(true); setErr(null); const x = await sign(kind, up ? v : { email: v.email, password: v.password }); setBusy(false); if (x) setErr(x); else done?.(); }}>
    {oops && !err && <p className="bad sm" role="alert">{oops}.</p>}{link && !up ? <p className="linkm">There is already an account for {link.email}. Log in to it once with its password, and {VIA[link.p][0]} will open it from then on.</p> : <Ways onErr={(m) => setErr(m ? { error: m } : null)} onDone={(to, isLink) => { if (isLink) { go('/login'); return; } gate.set({ why: null }); if (done) done(); else if (to) go(to); }} />}
    {up && field('name', 'Name', 'text', 'name')}{field('email', 'Email', 'email', 'email')}{field('password', 'Password', 'password', up ? 'new-password' : 'current-password', up ? 'At least 8 characters' : undefined)}
    {err && <p className="bad sm" role="alert">{err.error}.</p>}
    <button className="btn p" disabled={busy} style={{ height: 46, fontSize: 15 }}>{busy ? 'One moment' : up ? 'Create free account' : 'Log in'}</button>
    {admin ? null : <p className="sm mut c">{up ? 'Already have an account?' : 'New here?'} <button type="button" className="u b ink" onClick={swap}>{up ? 'Log in' : 'Create a free account'}</button></p>}</form>;
}
const Gets = () => <ul className="gets">{GETS.map((x) => <li key={x}><Check size={15} strokeWidth={3} />{x}</li>)}</ul>;
/** The popup. It opens by itself on a locked page and can be closed, but the page behind it stays locked. */
export function Gate() {
  const { why } = gate.use(), me = useMe(), [kind, setKind] = useState<'signup' | 'login'>('signup');
  useEffect(() => { if (!why) return; setKind('signup'); const f = (e: KeyboardEvent) => { if (e.key === 'Escape') gate.set({ why: null }); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [why]);
  if (!why || me.user) return null;
  return <><div className="scrim" onClick={() => gate.set({ why: null })} /><div className="gate" role="dialog" aria-modal="true" aria-label="Create an account"><button className="ic" aria-label="Close" onClick={() => gate.set({ why: null })}><X size={20} /></button>
    <h2>{kind === 'login' ? 'Welcome back' : reason(why, me.free)}</h2><p className="mut">{kind === 'login' ? 'Log in to open everything.' : 'Sign up to open the rest of the site. It is free. Without an account, your free views start again tomorrow.'}</p>{kind === 'signup' && <Gets />}<AuthForm kind={kind} swap={() => setKind(kind === 'signup' ? 'login' : 'signup')} /></div></>;
}
/** Stands in for a page the visitor cannot open yet. */
export function Wall({ e }: { e: string }) {
  const why = e.slice(LOCK.length), me = useMe();
  useEffect(() => { gate.set({ why }); }, [why]);
  return <div className="wall"><div className="fake" aria-hidden>{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</div><div className="card box"><Lock size={26} /><h2>{reason(why, me.free)}</h2><p className="mut">Create a free account to keep going, or come back tomorrow for more free views.</p><div className="row" style={{ justifyContent: 'center' }}><button className="btn p" onClick={() => gate.set({ why })}>Sign up</button><button className="btn" onClick={() => back()}>Go back</button></div></div></div>;
}
/** Shown under a list that stops early for visitors. */
export const More = ({ n, what }: { n: number; what: string }) => <button className="morew" onClick={() => gate.set({ why: 'board' })}><Lock size={18} /><span><b>{n.toLocaleString()} more {what}</b><span className="mut">Create a free account to see them all.</span></span><span className="btn p">Sign up</span></button>;
export function FreeLeft() {
  const { user, ready, left } = useMe(); if (user || !ready) return null;
  const a = (['player', 'team', 'game'] as const).map((k) => `${left[k]} ${k}${left[k] === 1 ? '' : 's'}`);
  return <p className="freebar"><span>Free views left today: <b>{a.join(', ')}</b></span><button className="u b" onClick={() => go('/signup')}>Sign up for everything</button></p>;
}
export function AccountPage({ kind }: { kind: 'signup' | 'login' }) {
  const { user, free } = useMe(), up = kind === 'signup', done = () => { gate.set({ why: null }); go('/'); };
  useEffect(() => { if (user) go('/', true); }, [user]);
  return <div className="acct"><section className="card pad"><h1>{up ? 'Create your account' : 'Log in'}</h1><p className="mut" style={{ margin: '8px 0 20px' }}>{up ? 'It is free and takes a few seconds.' : 'Pick up where you left off.'}</p><AuthForm kind={kind} swap={() => go(up ? '/login' : '/signup')} done={done} /></section>
    <aside><h2>What you get</h2><Gets /><p className="sm dim">Without an account you can open {free} players, {free} teams and {free} games a day.</p>{!up && <p className="sm dim">Forgot your password? Send a message with Help and we can reset it.</p>}{!up && <p className="sm"><A to="/admin" className="u">Admin sign in</A></p>}</aside></div>;
}
/** For pages that need no data from the server, and so would never be refused by it. */
export const Members = ({ children }: { children: ReactNode }) => { const { user, ready } = useMe(); return user || !ready ? <>{children}</> : <Wall e={`${LOCK}page`} />; };
/** Password, log out and delete, on the settings page. */
export function AccountCard() {
  const { user } = useMe(), { via } = site.use(), oops = why(usePath()), [mode, setMode] = useState<'' | 'password' | 'delete'>(''), [a, sa] = useState(''), [b, sb] = useState(''), [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const oa = useOAuth((t) => setMsg(t ? { ok: false, t: `${t}.` } : null), () => setMsg({ ok: true, t: 'Connected.' }));
  if (!user) return <Card t="Your account" w="w6 fillh"><div className="setb"><p className="mut">Sign up to open every page and keep your bets. It is free.</p><Gets /><div className="row"><A to="/signup" className="btn p">Sign up</A><A to="/login" className="btn">Log in</A></div></div></Card>;
  const show = (m: typeof mode) => { setMode(mode === m ? '' : m); sa(''); sb(''); setMsg(null); }, send = async (e: React.FormEvent) => { e.preventDefault(); const x = await sign(mode as 'password' | 'delete', mode === 'password' ? { now: a, next: b } : { password: a }); if (x) setMsg({ ok: false, t: `${x.error}.` }); else if (mode === 'password') { show(''); setMsg({ ok: true, t: 'Password saved. Other devices were logged out.' }); } };
  const all = [...new Set([...user.via, ...via])], line = (n: string, h: ReactNode, c?: ReactNode) => <div className="setl"><div><b>{n}</b><span>{h}</span></div>{c}</div>;
  return <Card t="Your account" w="w6 fillh"><div className="setb"><div className="row acme"><span className="avt" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span><div className="gr"><b>{user.name}</b><span className="mut el">{user.email}</span></div>{user.admin && <A to="/admin" className="btn">Open admin</A>}<button className="btn" onClick={() => logout()}>Log out</button></div>
    {line('Password', user.pw ? 'At least 8 characters. Changing it logs out your other devices.' : 'You log in without one. Set one to use your email as well.', <button className="btn" aria-expanded={mode === 'password'} onClick={() => show('password')}>{user.pw ? 'Change password' : 'Set a password'}</button>)}
    {all.length > 0 && line('Other ways to log in', 'Connect an account to log in with one tap', <div className="row wrap">{all.map((p) => user.via.includes(p) ? <button key={p} className="btn" onClick={async () => { const x = await ask('auth/unlink', { p }); if (x.error) setMsg({ ok: false, t: `${x.error}.` }); else { await refreshMe(true); setMsg({ ok: true, t: `${VIA[p][0]} no longer opens this account.` }); } }}>{VIA[p][1]}Disconnect {VIA[p][0]}</button> : <button key={p} type="button" className="btn" disabled={!!oa.busy} onClick={() => oa.start(p, 'link=1')}>{VIA[p][1]}{oa.busy === p ? 'Opening…' : `Connect ${VIA[p][0]}`}</button>)}</div>)}
    {line('Delete account', 'Removes your account and the bets saved in it', <button className="btn bad" aria-expanded={mode === 'delete'} onClick={() => show('delete')}>Delete account</button>)}
    {oops && !msg && <p className="sm bad" role="alert" style={{ marginTop: 12 }}>{oops}.</p>}
    {msg && <p className={`sm ${msg.ok ? 'good' : 'bad'}`} role="status" style={{ marginTop: 12 }}>{msg.t}</p>}
    {mode && <form className="auth" style={{ marginTop: 18, maxWidth: 380 }} onSubmit={send}>{mode === 'delete' && <p className="mut">This removes your account and the bets saved in it. It cannot be undone.</p>}{(user.pw || mode === 'delete') && <label className="fin">{!user.pw ? 'Type your email to confirm' : mode === 'delete' ? 'Password' : 'Current password'}<input type={user.pw ? 'password' : 'email'} required autoComplete={user.pw ? 'current-password' : 'off'} value={a} onChange={(e) => sa(e.target.value)} /></label>}{mode === 'password' && <label className="fin">New password<input type="password" required minLength={8} autoComplete="new-password" value={b} onChange={(e) => sb(e.target.value)} /><small>At least 8 characters</small></label>}<button className="btn p" style={{ height: 44 }}>{mode === 'delete' ? 'Delete my account' : 'Save new password'}</button></form>}</div></Card>;
}
export const SignIn = () => { const { user, ready } = useMe(); return !ready || user ? null : <><A to="/login" className="btn hide-s">Log in</A><A to="/signup" className="btn p hide-m">Sign up</A></>; };
