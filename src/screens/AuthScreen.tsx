import { FormEvent, useState } from 'react';
import { logIn, resetPassword, signUp } from '../data';
import { errText } from '../ui';
import { pendingInvite } from '../invite';
import { LegalLinks, LegalSheet } from '../components/Legal';
import { passwordProblem } from '../logic/signup';

export function AuthScreen() {
  const invite = pendingInvite();
  const [mode, setMode] = useState<'login' | 'signup'>(invite ? 'signup' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [legal, setLegal] = useState<'terms' | 'privacy' | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';
  const pwHint = signup && password ? passwordProblem(password, email) : null;

  function switchTo(m: 'login' | 'signup') {
    setMode(m); setError(''); setNote(''); setPassword('');
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNote('');
    setBusy(true);
    try {
      if (signup) await signUp(name, email, password, agreed);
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
      setNote('If that email has an account, a link to set a new password is on its way.');
    } catch (err) {
      setError(errText(err));
    }
  }

  return (
    <main className="auth">
      <div className="auth-card">
        <h1 className="wordmark big">Due</h1>
        <p className="muted center">Plan it. Prove it. Your friends check.</p>
        {invite && <p className="invited">You're invited to a group (code <b>{invite}</b>). {signup ? 'Sign up' : 'Log in'} to join.</p>}
        <form onSubmit={submit} className="stack">
          {signup && (
            <input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} autoComplete="name" />
          )}
          <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          <input
            type="password"
            placeholder={signup ? 'Password (8+ with a letter and a number)' : 'Password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={signup ? 8 : 6}
            autoComplete={signup ? 'new-password' : 'current-password'}
          />
          {pwHint && <p className="hint">{pwHint}</p>}
          {signup && (
            <label className="agree">
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              <span>
                I agree to the{' '}
                <button type="button" className="link small" onClick={() => setLegal('terms')}>Terms of Use</button> and{' '}
                <button type="button" className="link small" onClick={() => setLegal('privacy')}>Privacy &amp; photos</button>,
                and I'm 14 or older.
              </span>
            </label>
          )}
          {error && <p className="error">{error}</p>}
          {note && <p className="small">{note}</p>}
          <button className="btn primary block" disabled={busy || (signup && (!agreed || !!pwHint))}>
            {busy ? 'Please wait…' : signup ? 'Sign up' : 'Log in'}
          </button>
          {signup && <p className="muted small center">We'll email you a link to confirm it's really your email.</p>}
        </form>
        {!signup && (
          <button className="link small center-block" type="button" onClick={forgot}>Forgot password?</button>
        )}
      </div>
      <div className="auth-card switch">
        {!signup ? (
          <>New here? <button className="link" onClick={() => switchTo('signup')}>Sign up</button></>
        ) : (
          <>Have an account? <button className="link" onClick={() => switchTo('login')}>Log in</button></>
        )}
      </div>
      <section className="about">
        <p className="hero">Plan it. Prove it.<br />Your friends check.</p>
        <h2>How Due works</h2>
        <ol>
          <li><span>Make a group with 2 or more friends and agree on a penalty for each miss.</span></li>
          <li><span>Each day, plan your to-dos. Prove each one with photos.</span></li>
          <li><span>A friend checks your proof. Missed or rejected proof means you owe the penalty.</span></li>
        </ol>
        <p className="muted small about-promise">Your photos are seen only by your group. Never sold, never used for ads or AI.</p>
        <LegalLinks />
      </section>
      {legal && <LegalSheet start={legal} onClose={() => setLegal(null)} />}
    </main>
  );
}
