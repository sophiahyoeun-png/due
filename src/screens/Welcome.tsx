import { FormEvent, useState } from 'react';
import { signOut, User } from 'firebase/auth';
import { auth } from '../firebase';
import { acceptTerms, UserDoc } from '../data';
import { UsernameField } from '../components/UsernameField';
import { errText } from '../ui';
import { LegalSheet } from '../components/Legal';
import { t, tn } from '../i18n';

/** After Google sign-in (first time), or for an account made before the terms existed. */
export function Welcome({ user, existing }: { user: User; existing?: UserDoc }) {
  const [name, setName] = useState(existing?.name || user.displayName || '');
  const [username, setUsername] = useState('');
  const needsUsername = !existing?.username;
  const needsTerms = !existing?.termsVersion;
  const [agreed, setAgreed] = useState(false);
  const [legal, setLegal] = useState<'terms' | 'privacy' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await acceptTerms(user, name, username, existing ?? null);
    } catch (err) {
      setError(errText(err));
      setBusy(false);
    }
  }

  return (
    <div className="page narrow welcome">
      <h1 className="wordmark">solid-arity</h1>
      <form className="card stack" onSubmit={submit}>
        <h3>{existing ? t('One quick thing') : t('Welcome to solid-arity')}</h3>
        <p className="muted small">{t('Signed in as {email}', { email: user.email ?? '' })}</p>
        <label>
          {t('Your name (your friends see this)')}
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} autoComplete="name" />
        </label>
        {needsUsername && (
          <label>
            {t('Pick a username')}
            <UsernameField value={username} onChange={setUsername} />
          </label>
        )}
        {needsTerms ? (
        <label className="agree">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span>
            {tn("I agree to the {terms} and {privacy}, and I'm 14 or older.", {
              terms: <button type="button" className="link small" onClick={() => setLegal('terms')}>{t('Terms of Use')}</button>,
              privacy: <button type="button" className="link small" onClick={() => setLegal('privacy')}>{t('Privacy & photos')}</button>,
            })}
          </span>
        </label>
        ) : null}
        {error && <p className="error">{error}</p>}
        <button className="btn primary block" disabled={busy || (needsTerms && !agreed) || !name.trim() || (needsUsername && !username)}>{busy ? t('Please wait…') : t('Continue')}</button>
      </form>
      <button className="link center-block" onClick={() => signOut(auth)}>{t('Not you? Log out')}</button>
      {legal && <LegalSheet start={legal} onClose={() => setLegal(null)} />}
    </div>
  );
}
