import { ReactNode } from 'react';
import { Group, GroupRules } from './data';
import { locale, t as tr, tn } from './i18n';
import { isDone, isFailed, nextDeadline, Outcome, outcome, parseDayKey, Todo } from './logic/rules';

export const LABEL: Record<Outcome, string> = {
  open: 'Needs proof',
  waiting: 'Waiting for check',
  approved: 'Approved',
  auto_approved: 'Approved · auto',
  can_resubmit: 'Rejected · resubmit',
  missed: 'Missed',
  failed: 'Failed',
};

export function chipClass(o: Outcome) {
  if (isDone(o)) return 'chip good';
  if (isFailed(o)) return 'chip bad';
  if (o === 'can_resubmit') return 'chip warn';
  if (o === 'waiting') return 'chip info';
  return 'chip';
}

export function Chip({ t, now }: { t: Todo; now: number }) {
  const o = outcome(t, now);
  return <span className={chipClass(o)}>{tr(LABEL[o])}</span>;
}

export function timeLeft(until: number, now: number): string {
  const d = until - now;
  if (d <= 0) return tr('now');
  const h = Math.floor(d / 3_600_000);
  const m = Math.floor((d % 3_600_000) / 60_000);
  if (h >= 48) return tr('{n} days', { n: Math.floor(h / 24) });
  if (h >= 1) return tr('{h}h {m}m', { h, m });
  return tr('{m}m', { m });
}

export function dayLabel(key: string, today: string): string {
  if (key === today) return tr('Today');
  const d = parseDayKey(key);
  return d.toLocaleDateString(locale(), { weekday: 'short', month: 'short', day: 'numeric' });
}

export function penaltyText(r: GroupRules): string {
  const n = r.penaltyAmount.toLocaleString(locale());
  const u = r.penaltyUnit.trim();
  if (!u) return n;
  return u.length <= 2 ? `${u}${n}` : `${n} ${u}`;
}

export function formatAmount(r: GroupRules, amount: number) {
  return penaltyText({ ...r, penaltyAmount: amount });
}

/** "@jo_kim" next to a name, when that member has a username. */
export function Handle({ g, uid }: { g: Group; uid: string }) {
  const h = g.memberHandles?.[uid];
  return h ? <span className="handle">@{h}</span> : null;
}

export function nameOf(g: Group, uid: string) {
  return g.memberNames[uid] ?? tr('Former member');
}

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const hue = [...name].reduce((s, c) => s + c.charCodeAt(0), 0) % 360;
  return (
    <span
      className="avatar"
      style={{ width: size, height: size, fontSize: size * 0.42, background: `hsl(${hue} 30% 92%)`, color: `hsl(${hue} 35% 30%)` }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function TodoRow({ t, now, onOpen, sub }: { t: Todo; now: number; onOpen: () => void; sub?: ReactNode }) {
  const nd = nextDeadline(t, now);
  const o = outcome(t, now);
  return (
    <button className={`row o-${o}`} onClick={onOpen}>
      <span className={`dot ${isDone(o) ? 'good' : isFailed(o) ? 'bad' : ''}`} />
      <span className="row-main">
        <span className="row-title">{t.subject && <span className="subject">{tr(t.subject)}</span>}{t.title}</span>
        <span className="row-sub">
          {sub}
          {t.kind === 'long' && <span>{tr('Long-term · due {date}', { date: parseDayKey(t.day).toLocaleDateString(locale(), { month: 'short', day: 'numeric' }) })}</span>}
          {nd && <span>{tr('{time} left', { time: timeLeft(nd, now) })}</span>}
        </span>
      </span>
      <Chip t={t} now={now} />
    </button>
  );
}

const paths: Record<string, ReactNode> = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  list: <><path d="M9 6h11M9 12h11M9 18h11" /><path d="m3.5 6 1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2" /></>,
  check: <><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>,
  ledger: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>,
  camera: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  flag: <path d="M5 21V4m0 0h11l-2 4 2 4H5" />,
};

export function Icon({ name, size = 24 }: { name: keyof typeof paths | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export function RulesList({ g }: { g: Group }) {
  const r = g.rules;
  return (
    <ol className="rules">
      <li>{tn('Plan your daily to-dos before {time} each morning (or the night before).', { time: <b>{r.planByHour}:00</b> })}</li>
      <li>{tr('Prove each to-do with one or more photos. Daily: by midnight. Long-term: by its own date.')}</li>
      <li>{tr('The person before you in the circle checks your proof.')}</li>
      <li>{tr('Rejected? You get one resubmit within 6 hours.')}</li>
      <li>{g.mode === 'class'
        ? tr('No answer from your checker in 24 hours means approved, and the checker loses 1 point.')
        : tr('No answer from your checker in 24 hours means approved, and the checker pays the penalty.')}</li>
      {g.mode === 'class'
        ? <li>{tr('Each approved to-do earns 1 point. Missed or failed to-dos are recorded. Your teacher sees both.')}</li>
        : <li>{tn('Missed or failed = {amount} per to-do.', { amount: <b>{penaltyText(r)}</b> })} {r.penaltyText}</li>}
    </ol>
  );
}

export function errText(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  if (code.includes('invalid-credential') || code.includes('wrong-password')) return tr('Wrong email or password.');
  if (code.includes('email-already-in-use')) return tr('This email already has an account. Log in instead.');
  if (code.includes('weak-password') || code.includes('password-does-not-meet-requirements')) return tr('Password needs at least 8 characters, with a letter and a number.');
  if (code.includes('invalid-email')) return tr('That email does not look right.');
  if (code.includes('too-many-requests')) return tr('Too many tries. Wait a minute and try again.');
  if (code.includes('permission-denied')) return tr('Not allowed right now (maybe the time window closed).');
  if (code.includes('operation-not-allowed')) return tr('Google sign-in is not turned on yet. Use email for now.');
  if (code.includes('unauthorized-domain')) return tr('Google sign-in is not allowed on this website address yet. Use email for now.');
  if (code.includes('account-exists-with-different-credential')) return tr('This email already has an account. Log in with email and password.');
  if (code.includes('network')) return tr('No internet connection.');
  return e instanceof Error ? tr(e.message) : tr('Something went wrong.');
}
