import { FormEvent, useState } from 'react';
import { User } from 'firebase/auth';
import { AccountActions } from '../components/AccountActions';
import { createGroup, joinGroup } from '../data';
import { errText } from '../ui';
import { addDays, dayKey } from '../logic/rules';
import { clearInvite, pendingInvite } from '../invite';
import { t } from '../i18n';

export function GroupSetup({ user, myName, myHandle }: { user: User; myName: string; myHandle?: string }) {
  const [groupName, setGroupName] = useState('');
  const invited = pendingInvite();
  const [code, setCode] = useState(invited);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'friends' | 'class'>('friends');
  const [examName, setExamName] = useState('');
  const today = dayKey(new Date());
  const [examDay, setExamDay] = useState(addDays(today, 14));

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

  const startForm = (
    <form className="card stack" onSubmit={(e) => run(e, () => createGroup(user, myName, groupName.trim(), myHandle,
      mode === 'class' ? { exam: examName.trim() ? { name: examName.trim(), day: examDay } : null } : undefined))}>
      <h3>{t('Start a group')}</h3>
      <div className="mode-pick">
        <button type="button" aria-pressed={mode === 'friends'} onClick={() => setMode('friends')}>
          <b>{t('Friends')}</b><span>{t('Check each other, with a penalty.')}</span>
        </button>
        <button type="button" aria-pressed={mode === 'class'} onClick={() => setMode('class')}>
          <b>{t('Class')}</b><span>{t('For teachers. Students earn points before an exam.')}</span>
        </button>
      </div>
      <input placeholder={mode === 'class' ? t('Class name') : t('Group name')} value={groupName}
        onChange={(e) => setGroupName(e.target.value)} required maxLength={40} />
      {mode === 'class' && (
        <>
          <label>{t('Exam name')}
            <input placeholder={t('e.g. Midterm')} value={examName} onChange={(e) => setExamName(e.target.value)} maxLength={40} />
          </label>
          <label>{t('Exam date')}
            <input type="date" value={examDay} min={today} onChange={(e) => setExamDay(e.target.value)} />
          </label>
          <p className="muted small">{t('Each round is the 14 days before the exam. After it, set the next exam to start a new round.')}</p>
        </>
      )}
      <button className="btn primary block" disabled={busy}>{mode === 'class' ? t('Create class') : t('Create group')}</button>
    </form>
  );

  return (
    <div className="page narrow">
      <h1 className="wordmark">solid-arity</h1>
      <p className="lead">{t('Hi {name}. Start a group, or join your friends with their code.', { name: myName })}</p>

{invited ? (<>
      <form className="card stack" onSubmit={(e) => run(e, () => joinGroup(user, myName, code, myHandle).then(clearInvite))}>
        <h3>{t('Join with a code')}</h3>
        {invited && <p className="muted small">{t('Your invite code is filled in. Just tap Join.')}</p>}
        <input
          placeholder={t('6-letter code')}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          required
          minLength={6}
          maxLength={6}
          className="code-input"
          autoCapitalize="characters"
        />
        <button className="btn block" disabled={busy}>{t('Join group')}</button>
      </form>

      <div className="or">{t('or')}</div>

      {startForm}

</>) : (<>
      {startForm}

      <div className="or">{t('or')}</div>

      <form className="card stack" onSubmit={(e) => run(e, () => joinGroup(user, myName, code, myHandle).then(clearInvite))}>
        <h3>{t('Join with a code')}</h3>
        {invited && <p className="muted small">{t('Your invite code is filled in. Just tap Join.')}</p>}
        <input
          placeholder={t('6-letter code')}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          required
          minLength={6}
          maxLength={6}
          className="code-input"
          autoCapitalize="characters"
        />
        <button className="btn block" disabled={busy}>{t('Join group')}</button>
      </form>

</>)}

      {error && <p className="error center">{error}</p>}
      <AccountActions user={user} groupId={null} />
    </div>
  );
}
