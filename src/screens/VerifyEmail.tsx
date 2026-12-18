import { useEffect, useState } from 'react';
import { signOut, User } from 'firebase/auth';
import { auth } from '../firebase';
import { sendVerifyEmail, startOver } from '../data';
import { errText } from '../ui';
import { t, tn } from '../i18n';

/** Shown until the email link is clicked. Checks again by itself every few seconds. */
export function VerifyEmail({ user, onVerified }: { user: User; onVerified: () => void }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [wait, setWait] = useState(0);

  async function check(manual = false) {
    setError('');
    try {
      await user.reload();
      if (auth.currentUser?.emailVerified) {
        await auth.currentUser.getIdToken(true); // fresh pass so the database sees "confirmed"
        onVerified();
      } else if (manual) {
        setNote(t("Not confirmed yet. Open the email and tap the link, then come back here."));
      }
    } catch (e) {
      if (manual) setError(errText(e));
    }
  }

  useEffect(() => {
    const id = setInterval(() => check(), 4000);
    const onFocus = () => check();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(id); window.removeEventListener('focus', onFocus); };
  });

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  async function resend() {
    setError('');
    setNote('');
    try {
      await sendVerifyEmail(user);
      setNote(t('Sent again. Check your inbox, and the spam folder too.'));
      setWait(60);
    } catch (e) {
      setError(errText(e));
    }
  }

  return (
    <div className="page narrow verify">
      <h1 className="wordmark">solid-arity</h1>
      <div className="card stack">
        <h3>{t('Confirm your email')}</h3>
        <p>{tn('We sent a link to {email}. Open the email and tap the link to finish signing up.', { email: <b>{user.email}</b> })}</p>
        <p className="muted small">{t('Only the real owner of this inbox can open that link, so made-up emails never get in.')}</p>
        <p className="muted small">{tn("Can't find it? Look in spam or promotions. The email comes from {from}.", { from: <b>noreply@…firebaseapp.com</b> })}</p>
        <button className="btn primary block" onClick={() => check(true)}>{t("I've confirmed it")}</button>
        <button className="btn block" onClick={resend} disabled={wait > 0}>{wait > 0 ? t('Send again in {s}s', { s: wait }) : t('Send the email again')}</button>
        {note && <p className="small">{note}</p>}
        {error && <p className="error">{error}</p>}
      </div>
      <p className="muted small center">{t('Typed the wrong email?')} <button className="link" onClick={() => startOver()}>{t('Start over')}</button></p>
      <p className="muted small center">{t("You can't use solid-arity until this email is confirmed.")} <button className="link" onClick={() => signOut(auth)}>{t('Log out')}</button></p>
    </div>
  );
}
