import { useEffect, useState } from 'react';
import { signOut, User } from 'firebase/auth';
import { auth } from '../firebase';
import { sendVerifyEmail, startOver } from '../data';
import { errText } from '../ui';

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
        setNote("Not confirmed yet. Open the email and tap the link, then come back here.");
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
      setNote('Sent again. Check your inbox, and the spam folder too.');
      setWait(60);
    } catch (e) {
      setError(errText(e));
    }
  }

  return (
    <div className="page narrow verify">
      <h1 className="wordmark">Due</h1>
      <div className="card stack">
        <h3>Confirm your email</h3>
        <p>We sent a link to <b>{user.email}</b>. Open the email and tap the link to finish signing up.</p>
        <p className="muted small">Only the real owner of this inbox can open that link, so made-up emails never get in.</p>
        <p className="muted small">Can't find it? Look in spam or promotions. The email comes from <b>noreply@…firebaseapp.com</b>.</p>
        <button className="btn primary block" onClick={() => check(true)}>I've confirmed it</button>
        <button className="btn block" onClick={resend} disabled={wait > 0}>{wait > 0 ? `Send again in ${wait}s` : 'Send the email again'}</button>
        {note && <p className="small">{note}</p>}
        {error && <p className="error">{error}</p>}
      </div>
      <p className="muted small center">Typed the wrong email? <button className="link" onClick={() => startOver()}>Start over</button></p>
      <p className="muted small center">You can't use Due until this email is confirmed. <button className="link" onClick={() => signOut(auth)}>Log out</button></p>
    </div>
  );
}
