import { useEffect, useState } from 'react';
import { usernameFree } from '../data';
import { normUsername, usernameProblem } from '../logic/signup';
import { t } from '../i18n';

/** "@" username box that checks, while you type, whether the name is still free. */
export function UsernameField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [state, setState] = useState<'idle' | 'checking' | 'free' | 'taken' | 'error'>('idle');
  const problem = value ? usernameProblem(value) : null;

  useEffect(() => {
    if (!value || problem) { setState('idle'); return; }
    setState('checking');
    let live = true;
    const id = setTimeout(() => {
      usernameFree(value).then((free) => live && setState(free ? 'free' : 'taken'), () => live && setState('error'));
    }, 400);
    return () => { live = false; clearTimeout(id); };
  }, [value, problem]);

  const note = problem ? t(problem) : (state === 'checking' ? t('Checking…')
    : state === 'free' ? t('@{name} is yours if you want it.', { name: normUsername(value) })
    : state === 'taken' ? t('That username is taken. Try another one.')
    : t('A unique name only you have. Friends see it next to your name.'));
  return (
    <>
      <div className="at-field">
        <span aria-hidden="true">@</span>
        <input
          placeholder={t('username')} value={value} aria-label={t('Username')} required maxLength={21}
          autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username"
          onChange={(e) => onChange(e.target.value.replace(/^@/, '').replace(/\s/g, '').toLowerCase())}
        />
      </div>
      <p className={'hint' + (state === 'free' && !problem ? ' ok' : '')}>{note}</p>
    </>
  );
}
