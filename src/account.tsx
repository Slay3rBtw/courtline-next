import { Check, Lock, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { back, gate, go, LOCK, logout, sign, useMe } from './lib.ts';
import { A } from './ui.tsx';

const NAME: Record<string, string> = { player: 'player', team: 'team', game: 'game' };
const GETS = ['Every NBA and NFL prop, with every filter', 'All players, teams and matchups', 'Shot charts, trends, tools and odds from each book', 'Bets that are tracked and graded for you'];
const reason = (why: string, free: number) => (NAME[why] ? `You have opened your ${free} free ${NAME[why]}s` : why === 'bets' ? 'Track your bets with a free account' : why === 'board' ? 'See every prop with a free account' : 'This page needs a free account');

export function AuthForm({ kind, swap, done }: { kind: 'signup' | 'login'; swap: () => void; done?: () => void }) {
  const [v, set] = useState({ name: '', email: '', password: '' }), [err, setErr] = useState<{ error: string; field?: string } | null>(null), [busy, setBusy] = useState(false), up = kind === 'signup';
  useEffect(() => setErr(null), [kind]);
  const field = (k: 'name' | 'email' | 'password', n: string, type: string, auto: string, hint?: string) => <label className="fin" key={k}>{n}<input name={k} type={type} autoComplete={auto} required value={v[k]} minLength={k === 'password' && up ? 8 : undefined} aria-invalid={err?.field === k || undefined} onChange={(e) => set((x) => ({ ...x, [k]: e.target.value }))} />{hint && <small>{hint}</small>}</label>;
  return <form className="auth" onSubmit={async (e) => { e.preventDefault(); if (busy) return; setBusy(true); setErr(null); const x = await sign(kind, up ? v : { email: v.email, password: v.password }); setBusy(false); if (x) setErr(x); else done?.(); }}>
    {up && field('name', 'Name', 'text', 'name')}{field('email', 'Email', 'email', 'email')}{field('password', 'Password', 'password', up ? 'new-password' : 'current-password', up ? 'At least 8 characters' : undefined)}
    {err && <p className="bad sm" role="alert">{err.error}.</p>}
    <button className="btn p" disabled={busy} style={{ height: 46, fontSize: 15 }}>{busy ? 'One moment' : up ? 'Create free account' : 'Log in'}</button>
    <p className="sm mut c">{up ? 'Already have an account?' : 'New here?'} <button type="button" className="u b ink" onClick={swap}>{up ? 'Log in' : 'Create a free account'}</button></p></form>;
}
const Gets = () => <ul className="gets">{GETS.map((x) => <li key={x}><Check size={15} strokeWidth={3} />{x}</li>)}</ul>;
/** The popup. It opens by itself on a locked page and can be closed, but the page behind it stays locked. */
export function Gate() {
  const { why } = gate.use(), me = useMe(), [kind, setKind] = useState<'signup' | 'login'>('signup');
  useEffect(() => { if (!why) return; setKind('signup'); const f = (e: KeyboardEvent) => { if (e.key === 'Escape') gate.set({ why: null }); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [why]);
  if (!why || me.user) return null;
  return <><div className="scrim" onClick={() => gate.set({ why: null })} /><div className="gate" role="dialog" aria-modal="true" aria-label="Create an account"><button className="ic" aria-label="Close" onClick={() => gate.set({ why: null })}><X size={20} /></button>
    <h2>{kind === 'login' ? 'Welcome back' : reason(why, me.free)}</h2><p className="mut">{kind === 'login' ? 'Log in to open everything.' : 'Sign up to open the rest of the site. It is free.'}</p>{kind === 'signup' && <Gets />}<AuthForm kind={kind} swap={() => setKind(kind === 'signup' ? 'login' : 'signup')} /></div></>;
}
/** Stands in for a page the visitor cannot open yet. */
export function Wall({ e }: { e: string }) {
  const why = e.slice(LOCK.length), me = useMe();
  useEffect(() => { gate.set({ why }); }, [why]);
  return <div className="wall"><div className="fake" aria-hidden>{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</div><div className="card box"><Lock size={26} /><h2>{reason(why, me.free)}</h2><p className="mut">Create a free account to keep going.</p><div className="row" style={{ justifyContent: 'center' }}><button className="btn p" onClick={() => gate.set({ why })}>Sign up</button><button className="btn" onClick={() => back()}>Go back</button></div></div></div>;
}
/** Shown under a list that stops early for visitors. */
export const More = ({ n, what }: { n: number; what: string }) => <button className="morew" onClick={() => gate.set({ why: 'board' })}><Lock size={18} /><span><b>{n.toLocaleString()} more {what}</b><span className="mut">Create a free account to see them all.</span></span><span className="btn p">Sign up</span></button>;
export function FreeLeft() {
  const { user, ready, left } = useMe(); if (user || !ready) return null;
  const a = (['player', 'team', 'game'] as const).map((k) => `${left[k]} ${k}${left[k] === 1 ? '' : 's'}`);
  return <p className="freebar"><span>Free views left: <b>{a.join(', ')}</b></span><button className="u b" onClick={() => go('/signup')}>Sign up for everything</button></p>;
}
export function AccountPage({ kind }: { kind: 'signup' | 'login' }) {
  const { user } = useMe(), up = kind === 'signup', done = () => { gate.set({ why: null }); go('/'); };
  useEffect(() => { if (user) go('/', true); }, [user]);
  return <div className="acct"><section className="card pad"><h1>{up ? 'Create your account' : 'Log in'}</h1><p className="mut" style={{ margin: '8px 0 20px' }}>{up ? 'It is free and takes a few seconds.' : 'Pick up where you left off.'}</p><AuthForm kind={kind} swap={() => go(up ? '/login' : '/signup')} done={done} /></section>
    <aside><h2>What you get</h2><Gets /><p className="sm dim">Without an account you can open 3 players, 3 teams and 3 games.</p>{!up && <p className="sm dim">Forgot your password? Ask the site owner to reset it.</p>}</aside></div>;
}
/** For pages that need no data from the server, and so would never be refused by it. */
export const Members = ({ children }: { children: ReactNode }) => { const { user, ready } = useMe(); return user || !ready ? <>{children}</> : <Wall e={`${LOCK}page`} />; };
/** Password, log out and delete, on the settings page. */
export function AccountCard() {
  const { user } = useMe(), [mode, setMode] = useState<'' | 'password' | 'delete'>(''), [a, sa] = useState(''), [b, sb] = useState(''), [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  if (!user) return <section className="card pad" style={{ marginBottom: 16, maxWidth: 720 }}><h2>Your account</h2><p className="mut" style={{ margin: '6px 0 14px' }}>Sign up to open every page and keep your bets.</p><div className="row"><A to="/signup" className="btn p">Sign up</A><A to="/login" className="btn">Log in</A></div></section>;
  const show = (m: typeof mode) => { setMode(mode === m ? '' : m); sa(''); sb(''); setMsg(null); }, send = async (e: React.FormEvent) => { e.preventDefault(); const x = await sign(mode as 'password' | 'delete', mode === 'password' ? { now: a, next: b } : { password: a }); if (x) setMsg({ ok: false, t: `${x.error}.` }); else if (mode === 'password') { show(''); setMsg({ ok: true, t: 'Password changed. Other devices were logged out.' }); } };
  return <section className="card pad" style={{ marginBottom: 16, maxWidth: 720 }}><div className="row sp wrap"><div><h2>{user.name}</h2><p className="mut">{user.email}</p></div><div className="row wrap"><button className="btn" onClick={() => show('password')}>Change password</button><button className="btn" onClick={() => logout()}>Log out</button></div></div>
    {msg && <p className={`sm ${msg.ok ? 'good' : 'bad'}`} role="status" style={{ marginTop: 12 }}>{msg.t}</p>}
    {mode && <form className="auth" style={{ marginTop: 18, maxWidth: 380 }} onSubmit={send}>{mode === 'delete' && <p className="mut">This removes your account and the bets saved in it. It cannot be undone.</p>}<label className="fin">{mode === 'delete' ? 'Password' : 'Current password'}<input type="password" required autoComplete="current-password" value={a} onChange={(e) => sa(e.target.value)} /></label>{mode === 'password' && <label className="fin">New password<input type="password" required minLength={8} autoComplete="new-password" value={b} onChange={(e) => sb(e.target.value)} /><small>At least 8 characters</small></label>}<button className="btn p" style={{ height: 44 }}>{mode === 'delete' ? 'Delete my account' : 'Save new password'}</button></form>}
    <button className="u sm dim" style={{ marginTop: 14 }} onClick={() => show('delete')}>Delete account</button></section>;
}
export const SignIn = () => { const { user, ready } = useMe(); return !ready || user ? null : <><A to="/login" className="btn hide-s">Log in</A><A to="/signup" className="btn p hide-m">Sign up</A></>; };
