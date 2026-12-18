import { ReactNode } from 'react';
import { Group, GroupRules } from './data';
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
  return <span className={chipClass(o)}>{LABEL[o]}</span>;
}

export function timeLeft(until: number, now: number): string {
  const d = until - now;
  if (d <= 0) return 'now';
  const h = Math.floor(d / 3_600_000);
  const m = Math.floor((d % 3_600_000) / 60_000);
  if (h >= 48) return `${Math.floor(h / 24)} days`;
  if (h >= 1) return `${h}h ${m}m`;
  return `${m}m`;
}

export function dayLabel(key: string, today: string): string {
  if (key === today) return 'Today';
  const d = parseDayKey(key);
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export function penaltyText(r: GroupRules): string {
  const n = r.penaltyAmount.toLocaleString();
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
  return g.memberNames[uid] ?? 'Former member';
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
        <span className="row-title">{t.title}</span>
        <span className="row-sub">
          {sub}
          {t.kind === 'long' && <span>Long-term · due {parseDayKey(t.day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>}
          {nd && <span>{timeLeft(nd, now)} left</span>}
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
      <li>Plan your daily to-dos before <b>{r.planByHour}:00</b> each morning (or the night before).</li>
      <li>Prove each to-do with one or more photos. Daily: by <b>midnight</b>. Long-term: by its own date.</li>
      <li>The person before you in the circle checks your proof.</li>
      <li>Rejected? You get <b>one</b> resubmit within <b>6 hours</b>.</li>
      <li>No answer from your checker in <b>24 hours</b> means approved.</li>
      <li>Missed or failed = <b>{penaltyText(r)}</b> per to-do. {r.penaltyText}</li>
    </ol>
  );
}

export function errText(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  if (code.includes('invalid-credential') || code.includes('wrong-password')) return 'Wrong email or password.';
  if (code.includes('email-already-in-use')) return 'This email already has an account. Log in instead.';
  if (code.includes('weak-password') || code.includes('password-does-not-meet-requirements')) return 'Password needs at least 8 characters, with a letter and a number.';
  if (code.includes('invalid-email')) return 'That email does not look right.';
  if (code.includes('too-many-requests')) return 'Too many tries. Wait a minute and try again.';
  if (code.includes('permission-denied')) return 'Not allowed right now (maybe the time window closed).';
  if (code.includes('operation-not-allowed')) return 'Google sign-in is not turned on yet. Use email for now.';
  if (code.includes('unauthorized-domain')) return 'Google sign-in is not allowed on this website address yet. Use email for now.';
  if (code.includes('account-exists-with-different-credential')) return 'This email already has an account. Log in with email and password.';
  if (code.includes('network')) return 'No internet connection.';
  return e instanceof Error ? e.message : 'Something went wrong.';
}
