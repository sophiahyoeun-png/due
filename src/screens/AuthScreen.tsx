import { FormEvent, useState } from 'react';
import { logIn, resetPassword, signUp } from '../data';
import { errText } from '../ui';
import { pendingInvite } from '../invite';

export function AuthScreen() {
  const invite = pendingInvite();
  const [mode, setMode] = useState<'login' | 'signup'>(invite ? 'signup' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNote('');
    setBusy(true);
    try {
      if (mode === 'signup') await signUp(name.trim(), email.trim(), password);
      else await logIn(email.trim(), password);
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  async function forgot() {
    setError('');
    setNote('');
    if (!email.trim()) { setError('Type your email first.'); return; }
    try {
      await resetPassword(email.trim());
      setNote('Check your email for a link to set a new password.');
    } catch (err) {
      setError(errText(err));
    }
  }

  return (
    <main className="auth">
      <div className="auth-card">
        <h1 className="wordmark big">Due</h1>
        <p className="muted center">Plan it. Prove it. Your friends check.</p>
        {invite && <p className="invited">You're invited to a group (code <b>{invite}</b>). {mode === 'signup' ? 'Sign up' : 'Log in'} to join.</p>}
        <form onSubmit={submit} className="stack">
          {mode === 'signup' && (
            <input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} autoComplete="name" />
          )}
          <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          <input
            type="password"
            placeholder="Password (6+ characters)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          />
          {error && <p className="error">{error}</p>}
          {note && <p className="small">{note}</p>}
          <button className="btn primary block" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'signup' ? 'Sign up' : 'Log in'}
          </button>
        </form>
        {mode === 'login' && (
          <button className="link small center-block" type="button" onClick={forgot}>Forgot password?</button>
        )}
      </div>
      <div className="auth-card switch">
        {mode === 'login' ? (
          <>New here? <button className="link" onClick={() => setMode('signup')}>Sign up</button></>
        ) : (
          <>Have an account? <button className="link" onClick={() => setMode('login')}>Log in</button></>
        )}
      </div>
      <section className="about">
        <p className="hero">Plan it. Prove it.<br />Your friends check.</p>
        <h2>How Due works</h2>
        <ol>
          <li><span>Make a group of 3 or 4 friends and agree on a penalty for each miss.</span></li>
          <li><span>Each day, plan your to-dos. Prove each one with photos.</span></li>
          <li><span>A friend checks your proof. Missed or rejected proof means you owe the penalty.</span></li>
        </ol>
      </section>
    </main>
  );
}
