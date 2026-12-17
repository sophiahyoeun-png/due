import { FormEvent, useState } from 'react';
import { User } from 'firebase/auth';
import { AccountActions } from '../components/AccountActions';
import { createGroup, joinGroup } from '../data';
import { errText } from '../ui';
import { clearInvite, pendingInvite } from '../invite';

export function GroupSetup({ user, myName, myHandle }: { user: User; myName: string; myHandle?: string }) {
  const [groupName, setGroupName] = useState('');
  const invited = pendingInvite();
  const [code, setCode] = useState(invited);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(e: FormEvent, fn: () => Promise<unknown>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page narrow">
      <h1 className="wordmark">Due</h1>
      <p className="lead">Hi {myName}. Start a group, or join your friends with their code.</p>

{invited ? (<>
      <form className="card stack" onSubmit={(e) => run(e, () => joinGroup(user, myName, code, myHandle).then(clearInvite))}>
        <h3>Join with a code</h3>
        {invited && <p className="muted small">Your invite code is filled in. Just tap Join.</p>}
        <input
          placeholder="6-letter code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          required
          minLength={6}
          maxLength={6}
          className="code-input"
          autoCapitalize="characters"
        />
        <button className="btn block" disabled={busy}>Join group</button>
      </form>

      <div className="or">or</div>

      <form className="card stack" onSubmit={(e) => run(e, () => createGroup(user, myName, groupName.trim(), myHandle))}>
        <h3>Start a group</h3>
        <input placeholder="Group name" value={groupName} onChange={(e) => setGroupName(e.target.value)} required maxLength={40} />
        <button className="btn primary block" disabled={busy}>Create group</button>
      </form>

</>) : (<>
      <form className="card stack" onSubmit={(e) => run(e, () => createGroup(user, myName, groupName.trim(), myHandle))}>
        <h3>Start a group</h3>
        <input placeholder="Group name" value={groupName} onChange={(e) => setGroupName(e.target.value)} required maxLength={40} />
        <button className="btn primary block" disabled={busy}>Create group</button>
      </form>

      <div className="or">or</div>

      <form className="card stack" onSubmit={(e) => run(e, () => joinGroup(user, myName, code, myHandle).then(clearInvite))}>
        <h3>Join with a code</h3>
        {invited && <p className="muted small">Your invite code is filled in. Just tap Join.</p>}
        <input
          placeholder="6-letter code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          required
          minLength={6}
          maxLength={6}
          className="code-input"
          autoCapitalize="characters"
        />
        <button className="btn block" disabled={busy}>Join group</button>
      </form>

</>)}

      {error && <p className="error center">{error}</p>}
      <AccountActions user={user} groupId={null} />
    </div>
  );
}
