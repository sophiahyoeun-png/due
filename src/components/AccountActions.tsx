import { useState } from 'react';
import { signOut, User } from 'firebase/auth';
import { auth } from '../firebase';
import { deleteAccount, usesPassword } from '../data';
import { errText } from '../ui';

/** Log out + "Delete my account" (with password check). Shown on every signed-in screen. */
export function AccountActions({ user, groupId }: { user: User; groupId: string | null }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    setBusy(true);
    setError('');
    try {
      await deleteAccount(user, password, groupId);
    } catch (e) {
      setError(errText(e));
      setBusy(false);
    }
  }

  return (
    <div className="account-actions">
      <button className="btn block" onClick={() => signOut(auth)}>Log out</button>
      {!open && (
        <button className="link danger center-block" onClick={() => setOpen(true)}>Delete my account</button>
      )}
      {open && (
        <div className="card stack danger-card">
          <h3>Delete my account</h3>
          <p className="small">
            This removes your login, your profile, your to-dos and your photos, and takes you out of the group.
            It cannot be undone.
          </p>
          {usesPassword(user) ? (
            <input type="password" placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          ) : (
            <p className="muted small">Google will ask you to confirm it's you.</p>
          )}
          {error && <p className="error">{error}</p>}
          <div className="two">
            <button className="btn" onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
            <button className="btn danger" onClick={confirm} disabled={busy || (usesPassword(user) && password.length < 6)}>
              {busy ? 'Deleting…' : 'Delete forever'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
