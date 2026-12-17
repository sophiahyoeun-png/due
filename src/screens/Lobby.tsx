import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { Group, GroupRules, leaveGroup, saveRules, signRules, startGroup } from '../data';
import { AccountActions } from '../components/AccountActions';
import { canStartGroup, MAX_MEMBERS, MIN_MEMBERS } from '../logic/rules';
import { Avatar, errText, Handle, nameOf, RulesList } from '../ui';
import { inviteLink } from '../invite';
import { RulesWalkthrough } from '../components/RulesWalkthrough';

export function Lobby({ g, me, user }: { g: Group; me: string; user: User }) {
  const isOwner = g.ownerId === me;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(g.name);
  const [rules, setRules] = useState<GroupRules>(g.rules);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!editing) { setName(g.name); setRules(g.rules); }
  }, [g, editing]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try { await fn(); } catch (e) { setError(errText(e)); } finally { setBusy(false); }
  }

  const signedCount = g.members.filter((m) => g.signatures[m]).length;
  const ready = canStartGroup(g.members, g.signatures);

  return (
    <div className="page narrow">
      <h1 className="wordmark">Due</h1>
      <div className="card center">
        <div className="muted small">Invite code for {g.name}</div>
        <div className="invite">{g.inviteCode}</div>
        <div className="invite-acts">
          <button
            className="btn primary"
            onClick={async () => {
              const url = inviteLink(g.inviteCode);
              const text = `Join my Due group "${g.name}": ${url} (code ${g.inviteCode})`;
              try {
                if (navigator.share) { await navigator.share({ title: 'Join my Due group', text, url }); return; }
                await navigator.clipboard.writeText(text);
                setCopied(true); setTimeout(() => setCopied(false), 1500);
              } catch { /* closed the share sheet */ }
            }}
          >
            {copied ? 'Link copied' : 'Share invite link'}
          </button>
          <button
            className="btn"
            onClick={() => {
              navigator.clipboard?.writeText(g.inviteCode).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
            }}
          >
            Copy code
          </button>
        </div>
        <p className="muted small">Share it with your friends (up to {MAX_MEMBERS - 1}).</p>
      </div>

      <div className="card">
        <h3>Members · {g.members.length}/{MAX_MEMBERS}</h3>
        <p className="muted small">This order is the circle: each person is checked by the one above them (the first by the last).</p>
        <ul className="members">
          {g.members.map((m) => (
            <li key={m}>
              <Avatar name={nameOf(g, m)} size={32} />
              <span className="grow">{nameOf(g, m)}<Handle g={g} uid={m} />{m === g.ownerId && <span className="muted small"> · owner</span>}</span>
              <span className={g.signatures[m] ? 'chip good' : 'chip'}>{g.signatures[m] ? 'Signed' : 'Not signed'}</span>
            </li>
          ))}
        </ul>
      </div>

      {editing ? (
        <div className="card">
          <h3>Edit rules</h3>
        {editing && (
          <div className="stack">
            <label>Group name<input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
            <div className="two">
              <label>Penalty per miss
                <input type="number" min={0} inputMode="decimal" value={rules.penaltyAmount}
                  onChange={(e) => setRules({ ...rules, penaltyAmount: Math.max(0, Number(e.target.value) || 0) })} />
              </label>
              <label>Unit
                <input value={rules.penaltyUnit} maxLength={20} placeholder="₩, $, coffees…"
                  onChange={(e) => setRules({ ...rules, penaltyUnit: e.target.value })} />
              </label>
            </div>
            <label>What happens with it
              <textarea value={rules.penaltyText} maxLength={300} onChange={(e) => setRules({ ...rules, penaltyText: e.target.value })} />
            </label>
            <label>Plan today's to-dos before
              <select value={rules.planByHour} onChange={(e) => setRules({ ...rules, planByHour: Number(e.target.value) })}>
                {Array.from({ length: 10 }, (_, i) => i + 5).map((h) => <option key={h} value={h}>{h}:00</option>)}
              </select>
            </label>
            <p className="muted small">Saving clears all signatures. Everyone signs again.</p>
            <div className="two">
              <button className="btn" onClick={() => setEditing(false)}>Cancel</button>
              <button className="btn primary" disabled={busy || !name.trim()}
                onClick={() => run(async () => { await saveRules(g.id, name.trim(), rules); setEditing(false); })}>
                Save
              </button>
            </div>
          </div>
        )}
        </div>
      ) : !g.signatures[me] ? (
        <>
          <div className="row-between wt-head">
            <h3>Read the rules, then sign</h3>
            {isOwner && <button className="link" onClick={() => setEditing(true)}>Edit</button>}
          </div>
          <RulesWalkthrough g={g} me={me} busy={busy} onSign={() => run(() => signRules(g.id, me))} />
        </>
      ) : (
        <div className="card">
          <div className="row-between">
            <h3>✓ You signed</h3>
            {isOwner && <button className="link" onClick={() => setEditing(true)}>Edit</button>}
          </div>
          <p className="muted small">{signedCount} of {g.members.length} signed.</p>
          <details className="rules-details">
            <summary>See the rules</summary>
            <RulesList g={g} />
          </details>
        </div>
      )}

      {isOwner && !editing && (
        <>
          <button className="btn block dark" disabled={busy || !ready} onClick={() => run(() => startGroup(g))}>
            Lock rules and start
          </button>
          {!ready && (
            <p className="muted small center">
              Start needs at least {MIN_MEMBERS} members (up to {MAX_MEMBERS}) and every signature.
            </p>
          )}
        </>
      )}
      {!isOwner && <p className="muted small center">{nameOf(g, g.ownerId)} starts the group when everyone has signed.</p>}

      {error && <p className="error center">{error}</p>}
      <button
        className="link center-block"
        onClick={() => window.confirm(g.members.length === 1 ? 'Leave and delete this group?' : 'Leave this group?') && run(() => leaveGroup(me, g.id))}
      >
        Leave group
      </button>
      <AccountActions user={user} groupId={g.id} />
    </div>
  );
}
