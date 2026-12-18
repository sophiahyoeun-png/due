import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { Exam, Group, GroupRules, leaveGroup, saveRules, signRules, startGroup } from '../data';
import { AccountActions } from '../components/AccountActions';
import { addDays, canStartGroup, circleOf, dayKey, MAX_MEMBERS, MIN_MEMBERS } from '../logic/rules';
import { CircleView } from '../components/CircleView';
import { Avatar, errText, Handle, nameOf, RulesList } from '../ui';
import { inviteLink } from '../invite';
import { RulesWalkthrough } from '../components/RulesWalkthrough';
import { t } from '../i18n';

export function Lobby({ g, me, user }: { g: Group; me: string; user: User }) {
  const isOwner = g.ownerId === me;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(g.name);
  const [rules, setRules] = useState<GroupRules>(g.rules);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const isClass = g.mode === 'class';
  const isTeacher = !!g.teacherId && g.teacherId === me;
  const circle = circleOf(g.members, g.teacherId);
  const [exam, setExamState] = useState<Exam>(g.exam ?? { name: '', day: addDays(dayKey(new Date()), 14) });

  useEffect(() => {
    if (!editing) { setName(g.name); setRules(g.rules); if (g.exam) setExamState(g.exam); }
  }, [g, editing]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try { await fn(); } catch (e) { setError(errText(e)); } finally { setBusy(false); }
  }

  const signedCount = g.members.filter((m) => g.signatures[m]).length;
  const ready = canStartGroup(g.members, g.signatures, g.teacherId);

  return (
    <div className="page narrow">
      <h1 className="wordmark">solid-arity</h1>
      <div className="card center">
        <div className="muted small">{t('Invite code for {group}', { group: g.name })}</div>
        <div className="invite">{g.inviteCode}</div>
        <div className="invite-acts">
          <button
            className="btn primary"
            onClick={async () => {
              const url = inviteLink(g.inviteCode);
              const text = t('Join my solid-arity group "{group}": {url} (code {code})', { group: g.name, url, code: g.inviteCode });
              try {
                if (navigator.share) { await navigator.share({ title: t('Join my solid-arity group'), text, url }); return; }
                await navigator.clipboard.writeText(text);
                setCopied(true); setTimeout(() => setCopied(false), 1500);
              } catch { /* closed the share sheet */ }
            }}
          >
            {copied ? t('Link copied') : t('Share invite link')}
          </button>
          <button
            className="btn"
            onClick={() => {
              navigator.clipboard?.writeText(g.inviteCode).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
            }}
          >
            {t('Copy code')}
          </button>
        </div>
        <p className="muted small">{t('Share it with your friends (up to {n}).', { n: MAX_MEMBERS - 1 })}</p>
      </div>

      <div className="card">
        <h3>{isClass ? t('Students') : t('Members')} · {circle.length}/{MAX_MEMBERS}</h3>
        <p className="muted small">{t('This order is the circle: each person is checked by the one above them (the first by the last).')}</p>
        {circle.length > 1 && <CircleView g={g} order={circle} me={me} />}
        <ul className="members">
          {g.members.map((m) => (
            <li key={m}>
              <Avatar name={nameOf(g, m)} size={32} />
              <span className="grow">{nameOf(g, m)}<Handle g={g} uid={m} />{m === g.teacherId ? <span className="muted small"> · {t('teacher')}</span> : m === g.ownerId && <span className="muted small"> · {t('owner')}</span>}</span>
              <span className={g.signatures[m] ? 'chip good' : 'chip'}>{g.signatures[m] ? t('Signed') : t('Not signed')}</span>
            </li>
          ))}
        </ul>
      </div>

      {editing ? (
        <div className="card">
          <h3>{t('Edit rules')}</h3>
        {editing && (
          <div className="stack">
            <label>{isClass ? t('Class name') : t('Group name')}<input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
            {isClass && (
              <div className="two">
                <label>{t('Exam name')}<input value={exam.name} maxLength={40} placeholder={t('e.g. Midterm')} onChange={(e) => setExamState({ ...exam, name: e.target.value })} /></label>
                <label>{t('Exam date')}<input type="date" value={exam.day} onChange={(e) => setExamState({ ...exam, day: e.target.value })} /></label>
              </div>
            )}
            {!isClass && <>
            <div className="two">
              <label>{t('Penalty per miss')}
                <input type="number" min={0} inputMode="decimal" value={rules.penaltyAmount}
                  onChange={(e) => setRules({ ...rules, penaltyAmount: Math.max(0, Number(e.target.value) || 0) })} />
              </label>
              <label>{t('Unit')}
                <input value={rules.penaltyUnit} maxLength={20} placeholder={t('₩, $, coffees…')}
                  onChange={(e) => setRules({ ...rules, penaltyUnit: e.target.value })} />
              </label>
            </div>
            <label>{t('What happens with it')}
              <textarea value={rules.penaltyText} maxLength={300} onChange={(e) => setRules({ ...rules, penaltyText: e.target.value })} />
            </label>
            </>}
            <label>{t("Plan today's to-dos before")}
              <select value={rules.planByHour} onChange={(e) => setRules({ ...rules, planByHour: Number(e.target.value) })}>
                {Array.from({ length: 10 }, (_, i) => i + 5).map((h) => <option key={h} value={h}>{h}:00</option>)}
              </select>
            </label>
            <p className="muted small">{t('Saving clears all signatures. Everyone signs again.')}</p>
            <div className="two">
              <button className="btn" onClick={() => setEditing(false)}>{t('Cancel')}</button>
              <button className="btn primary" disabled={busy || !name.trim()}
                onClick={() => run(async () => { await saveRules(g.id, name.trim(), rules, isClass ? (exam.name.trim() ? { name: exam.name.trim(), day: exam.day } : null) : undefined); setEditing(false); })}>
                {t('Save')}
              </button>
            </div>
          </div>
        )}
        </div>
      ) : !g.signatures[me] && isTeacher ? (
        <div className="card">
          <div className="row-between">
            <h3>{t('Rules')}</h3>
            <button className="link" onClick={() => setEditing(true)}>{t('Edit')}</button>
          </div>
          <p className="muted small">{t('You are the teacher. You see everyone and do not plan to-dos yourself. Students check each other in the circle.')}</p>
          <RulesList g={g} />
          <button className="btn primary block" disabled={busy} onClick={() => run(() => signRules(g.id, me))}>{t('Agree and sign')}</button>
        </div>
      ) : !g.signatures[me] ? (
        <>
          <div className="row-between wt-head">
            <h3>{t('Rules')}</h3>
            {isOwner && <button className="link" onClick={() => setEditing(true)}>{t('Edit')}</button>}
          </div>
          <RulesWalkthrough g={g} me={me} busy={busy} onSign={() => run(() => signRules(g.id, me))} />
        </>
      ) : (
        <div className="card">
          <div className="row-between">
            <h3>✓ {t('You signed')}</h3>
            {isOwner && <button className="link" onClick={() => setEditing(true)}>{t('Edit')}</button>}
          </div>
          <p className="muted small">{t('{n} of {total} signed.', { n: signedCount, total: g.members.length })}</p>
          <details className="rules-details">
            <summary>{t('See the rules')}</summary>
            <RulesList g={g} />
          </details>
        </div>
      )}

      {isOwner && !editing && (
        <>
          <button className="btn block dark" disabled={busy || !ready} onClick={() => run(() => startGroup(g))}>
            {t('Lock rules and start')}
          </button>
          {!ready && (
            <p className="muted small center">
              {t('Start needs at least {min} members (up to {max}) and every signature.', { min: MIN_MEMBERS, max: MAX_MEMBERS })}
            </p>
          )}
        </>
      )}
      {!isOwner && <p className="muted small center">{t('{name} starts the group when everyone has signed.', { name: nameOf(g, g.ownerId) })}</p>}

      {error && <p className="error center">{error}</p>}
      <button
        className="link center-block"
        onClick={() => window.confirm(g.members.length === 1 ? t('Leave and delete this group?') : t('Leave this group?')) && run(() => leaveGroup(me, g.id))}
      >
        {t('Leave group')}
      </button>
      <AccountActions user={user} groupId={g.id} />
    </div>
  );
}
