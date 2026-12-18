import { FormEvent, useState } from 'react';
import { logIn, resetPassword, signInWithGoogle, signUp } from '../data';
import { errText } from '../ui';
import { t, tn } from '../i18n';
import { LangPicker } from '../components/LangPicker';
import { pendingInvite } from '../invite';
import { LegalLinks, LegalSheet } from '../components/Legal';
import { UsernameField } from '../components/UsernameField';
import { PasswordInput } from '../components/PasswordInput';
import { emailSuggestion, passwordProblem } from '../logic/signup';

export function AuthScreen() {
  const invite = pendingInvite();
  const [mode, setMode] = useState<'login' | 'signup'>(invite ? 'signup' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [legal, setLegal] = useState<'terms' | 'privacy' | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<false | 'email' | 'google'>(false);
  const signup = mode === 'signup';
  const pwHint = signup && password ? passwordProblem(password, email) : null;
  const fix = signup ? emailSuggestion(email) : null;

  function switchTo(m: 'login' | 'signup') {
    setMode(m); setError(''); setNote(''); setPassword('');
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNote('');
    setBusy('email');
    try {
      if (signup) await signUp(name, username, email, password, agreed);
      else await logIn(email.trim(), password);
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setError('');
    setNote('');
    setBusy('google');
    try {
      await signInWithGoogle();
    } catch (err) {
      const code = (err as { code?: string }).code ?? '';
      if (!code.includes('popup-closed') && !code.includes('cancelled-popup')) setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  async function forgot() {
    setError('');
    setNote('');
    if (!email.trim()) { setError(t('Type your email first.')); return; }
    try {
      await resetPassword(email.trim());
      setNote(t('If that email has an account, a link to set a new password is on its way.'));
    } catch (err) {
      setError(errText(err));
    }
  }

  return (
    <main className="auth">
      <LangPicker className="auth-lang" />
      <div className="auth-card">
        <h1 className="wordmark big">solid-arity</h1>
        <p className="muted center">{t('Plan it. Prove it. Your friends check.')}</p>
        {invite && <p className="invited">{tn(signup ? "You're invited to a group (code {code}). Sign up to join." : "You're invited to a group (code {code}). Log in to join.", { code: <b>{invite}</b> })}</p>}
        <button className="btn google block" type="button" onClick={google} disabled={busy === 'email'}>
          <GoogleG /> {t('Continue with Google')}
        </button>
        <div className="or-line"><span>{t('or with email')}</span></div>
        <form onSubmit={submit} className="stack">
          {signup && (
            <>
              <input placeholder={t('Your name')} value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} autoComplete="name" />
              <UsernameField value={username} onChange={setUsername} />
            </>
          )}
          <input type="email" placeholder={t('Email')} value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          {fix && (
            <p className="hint">{tn('Did you mean {email}?', { email: <button type="button" className="link" onClick={() => setEmail(fix)}>{fix}</button> })}</p>
          )}
          <PasswordInput
            placeholder={signup ? t('Password (8+ with a letter and a number)') : t('Password')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={signup ? 8 : 6}
            autoComplete={signup ? 'new-password' : 'current-password'}
          />
          {pwHint && <p className="hint">{t(pwHint)}</p>}
          {signup && (
            <label className="agree">
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              <span>
                {tn("I agree to the {terms} and {privacy}, and I'm 14 or older.", {
                  terms: <button type="button" className="link small" onClick={() => setLegal('terms')}>{t('Terms of Use')}</button>,
                  privacy: <button type="button" className="link small" onClick={() => setLegal('privacy')}>{t('Privacy & photos')}</button>,
                })}
              </span>
            </label>
          )}
          {error && <p className="error">{error}</p>}
          {note && <p className="small">{note}</p>}
          <button className="btn primary block" disabled={busy === 'email' || (signup && (!agreed || !!pwHint))}>
            {busy === 'email' ? t('Please wait…') : signup ? t('Sign up') : t('Log in')}
          </button>
          {signup && <p className="muted small center">{t("We'll email you a link to confirm it's really your email.")}</p>}
        </form>
        {!signup && (
          <button className="link small center-block" type="button" onClick={forgot}>{t('Forgot password?')}</button>
        )}
      </div>
      <div className="auth-card switch">
        {!signup ? (
          <>{t('New here?')} <button className="link" onClick={() => switchTo('signup')}>{t('Sign up')}</button></>
        ) : (
          <>{t('Have an account?')} <button className="link" onClick={() => switchTo('login')}>{t('Log in')}</button></>
        )}
      </div>
      <section className="about">
        <p className="hero">{t('Plan it. Prove it.')}<br />{t('Your friends check.')}</p>
        <h2>{t('How solid-arity works')}</h2>
        <ol>
          <li><span>{t('Make a group with 2 or more friends and agree on a penalty for each miss.')}</span></li>
          <li><span>{t('Each day, plan your to-dos. Prove each one with photos.')}</span></li>
          <li><span>{t('A friend checks your proof. Missed or rejected proof means you owe the penalty.')}</span></li>
        </ol>
        <p className="muted small about-promise">{t('Your photos are seen only by your group. Never sold, never used for ads or AI.')}</p>
        <LegalLinks />
      </section>
      {legal && <LegalSheet start={legal} onClose={() => setLegal(null)} />}
    </main>
  );
}

function GoogleG() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
