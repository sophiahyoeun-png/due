import { FormEvent, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { addTodo, Group, markPaid, unmarkPaid } from '../data';
import {
  addDays, canPlanFor, computeLedger, dayKey, endOfDay, isDone, isFailed, isValidLongDeadline, Kind,
  outcome, personCheckedBy, streak, Todo, verifierFor,
} from '../logic/rules';
import { AccountActions } from '../components/AccountActions';
import { LegalLinks } from '../components/Legal';
import { PalettePicker } from '../components/PalettePicker';
import { Avatar, dayLabel, Handle, errText, formatAmount, nameOf, penaltyText, RulesList, TodoRow } from '../ui';

export interface TabProps {
  g: Group;
  me: string;
  todos: Todo[];
  now: number;
  open: (t: Todo) => void;
}

const byDeadline = (a: Todo, b: Todo) => a.deadline - b.deadline || a.createdAt - b.createdAt;

/** Today's daily to-dos plus long-term ones still in play (or finished today). */
function relevantToday(todos: Todo[], uid: string, today: string, now: number) {
  return todos
    .filter((t) => t.ownerId === uid)
    .filter((t) => (t.kind === 'daily' ? t.day === today : !['approved', 'auto_approved', 'missed', 'failed'].includes(outcome(t, now)) || t.day === today))
    .sort(byDeadline);
}

// ---------------- Home: everyone, today ----------------

function BigDate({ now }: { now: number }) {
  const d = new Date(now);
  return (
    <div className="date" aria-label={d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}>
      <span className="d">{d.getDate()}</span>
      <span className="mo">{d.toLocaleDateString(undefined, { month: 'long' })} <span className="yr">{d.getFullYear()}</span></span>
      <span className="wd">{d.toLocaleDateString(undefined, { weekday: 'long' })}</span>
    </div>
  );
}

export function HomeTab({ g, me, todos, now, open }: TabProps) {
  const today = dayKey(new Date(now));
  const order = g.members;
  return (
    <div className="page">
      <BigDate now={now} />
      {order.map((uid) => {
        const list = relevantToday(todos, uid, today, now);
        const done = list.filter((t) => isDone(outcome(t, now))).length;
        const s = streak(todos, uid, now);
        return (
          <section className="card person" key={uid}>
            <header className="person-head">
              <Avatar name={nameOf(g, uid)} />
              <div className="grow">
                <div className="strong">{nameOf(g, uid)}<Handle g={g} uid={uid} />{uid === me && <span className="muted"> (you)</span>}</div>
                <div className="muted small">
                  Checked by {nameOf(g, verifierFor(order, uid))}
                  {s > 0 && <> · {s}-day streak</>}
                </div>
              </div>
              <div className="progress-num">{done}/{list.length}</div>
            </header>
            {list.length > 0 && (
              <div className="bar"><span style={{ width: `${(done / list.length) * 100}%` }} /></div>
            )}
            {list.length === 0 && <p className="muted small">No to-dos planned for today.</p>}
            <div className="rows">
              {list.map((t) => <TodoRow key={t.id} t={t} now={now} onOpen={() => open(t)} />)}
            </div>
          </section>
        );
      })}
    </div>
  );
}

// ---------------- Mine: plan + prove ----------------

export function MineTab({ g, me, todos, now, open }: TabProps) {
  const today = dayKey(new Date(now));
  const tomorrow = addDays(today, 1);
  const canToday = canPlanFor(today, now, g.rules.planByHour);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<Kind>('daily');
  const [day, setDay] = useState<string>(canToday ? today : tomorrow);
  const [longDay, setLongDay] = useState(addDays(today, 7));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const mine = todos.filter((t) => t.ownerId === me);
  const todayList = mine.filter((t) => t.kind === 'daily' && t.day === today).sort(byDeadline);
  const tomorrowList = mine.filter((t) => t.kind === 'daily' && t.day === tomorrow).sort(byDeadline);
  const longList = mine.filter((t) => t.kind === 'long' && !isDone(outcome(t, now)) && !isFailed(outcome(t, now))).sort(byDeadline);
  const past = mine
    .filter((t) => (t.kind === 'daily' ? t.day < today : isDone(outcome(t, now)) || isFailed(outcome(t, now))))
    .filter((t) => t.day >= addDays(today, -14))
    .sort((a, b) => b.deadline - a.deadline);

  const effectiveDay = day === today && !canToday ? tomorrow : day;

  async function add(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (kind === 'daily' && !canPlanFor(effectiveDay, Date.now(), g.rules.planByHour)) {
      setError(`Today's to-dos must be planned before ${g.rules.planByHour}:00. Plan for tomorrow instead.`);
      return;
    }
    if (kind === 'long' && !isValidLongDeadline(longDay, Date.now())) {
      setError('Pick a deadline from tomorrow up to one year ahead.');
      return;
    }
    setBusy(true);
    const text = title.trim();
    setTitle('');
    try {
      const d = kind === 'daily' ? effectiveDay : longDay;
      await addTodo(g, me, text, kind, d, endOfDay(d));
    } catch (err) {
      setTitle(text);
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <form className="card stack" onSubmit={add}>
        <h3>Plan a to-do</h3>
        <input placeholder="e.g. Run 5 km" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required />
        <div className="seg">
          <button type="button" className={kind === 'daily' ? 'on' : ''} onClick={() => setKind('daily')}>Daily</button>
          <button type="button" className={kind === 'long' ? 'on' : ''} onClick={() => setKind('long')}>Long-term</button>
        </div>
        {kind === 'daily' ? (
          <div className="seg">
            <button type="button" disabled={!canToday} className={effectiveDay === today ? 'on' : ''} onClick={() => setDay(today)}>
              Today{!canToday && ` (closed at ${g.rules.planByHour}:00)`}
            </button>
            <button type="button" className={effectiveDay === tomorrow ? 'on' : ''} onClick={() => setDay(tomorrow)}>Tomorrow</button>
          </div>
        ) : (
          <label>Deadline (end of this day)
            <input type="date" value={longDay} min={addDays(today, 1)} max={addDays(today, 365)} onChange={(e) => setLongDay(e.target.value)} />
          </label>
        )}
        <p className="muted small">
          {kind === 'daily' ? 'Proof due by midnight of that day.' : 'Proof due by the end of the deadline day.'} Checked by{' '}
          {nameOf(g, verifierFor(g.members, me))}. You can delete a to-do only in the first 10 minutes.
        </p>
        {error && <p className="error">{error}</p>}
        <button className="btn primary block" disabled={busy || !title.trim()}>Add</button>
      </form>

      <List title="Today" items={todayList} now={now} open={open} empty={canToday ? `Plan before ${g.rules.planByHour}:00.` : 'Nothing planned for today.'} />
      {tomorrowList.length > 0 && <List title="Tomorrow" items={tomorrowList} now={now} open={open} />}
      {longList.length > 0 && <List title="Long-term" items={longList} now={now} open={open} />}
      {past.length > 0 && <List title="Last 2 weeks" items={past} now={now} open={open} showDay today={today} />}
    </div>
  );
}

function List({ title, items, now, open, empty, showDay, today }: {
  title: string; items: Todo[]; now: number; open: (t: Todo) => void; empty?: string; showDay?: boolean; today?: string;
}) {
  return (
    <section className="card">
      <h3>{title}</h3>
      {items.length === 0 && empty && <p className="muted small">{empty}</p>}
      <div className="rows">
        {items.map((t) => (
          <TodoRow key={t.id} t={t} now={now} onOpen={() => open(t)} sub={showDay && today ? <span>{dayLabel(t.day, today)}</span> : undefined} />
        ))}
      </div>
    </section>
  );
}

// ---------------- Check: the person I verify ----------------

export function CheckTab({ g, me, todos, now, open }: TabProps) {
  const target = personCheckedBy(g.members, me);
  const mineToCheck = todos.filter((t) => t.verifierId === me);
  const waiting = mineToCheck.filter((t) => outcome(t, now) === 'waiting').sort((a, b) => (a.submittedAt ?? 0) - (b.submittedAt ?? 0));
  const recent = mineToCheck
    .filter((t) => t.decidedAt || outcome(t, now) === 'auto_approved')
    .sort((a, b) => (b.decidedAt ?? b.submittedAt ?? 0) - (a.decidedAt ?? a.submittedAt ?? 0))
    .slice(0, 15);
  const today = dayKey(new Date(now));

  return (
    <div className="page">
      <div className="card person-head">
        <Avatar name={nameOf(g, target)} />
        <div className="grow">
          <div className="muted small">You check</div>
          <div className="strong">{nameOf(g, target)}</div>
        </div>
      </div>
      <section className="card">
        <h3>Waiting for you · {waiting.length}</h3>
        {waiting.length === 0 && <p className="muted small">All caught up. Proof shows up here when it is sent.</p>}
        <p className="muted small">No answer in 24 hours counts as approved.</p>
        <div className="rows">
          {waiting.map((t) => (
            <TodoRow key={t.id} t={t} now={now} onOpen={() => open(t)} sub={<span>{nameOf(g, t.ownerId)} · {t.photoCount} photo{t.photoCount > 1 ? 's' : ''}</span>} />
          ))}
        </div>
      </section>
      {recent.length > 0 && (
        <section className="card">
          <h3>Recently checked</h3>
          <div className="rows">
            {recent.map((t) => <TodoRow key={t.id} t={t} now={now} onOpen={() => open(t)} sub={<span>{dayLabel(t.day, today)}</span>} />)}
          </div>
        </section>
      )}
    </div>
  );
}

// ---------------- Ledger ----------------

export function LedgerTab({ g, me, todos, now, settled }: TabProps & { settled: Set<string> }) {
  const penalty = { amount: g.rules.penaltyAmount, unit: g.rules.penaltyUnit, text: g.rules.penaltyText };
  const { debts, balances } = useMemo(() => computeLedger(todos, now, g.members, penalty, settled), [todos, now, g, settled]); // eslint-disable-line
  const [error, setError] = useState('');
  const today = dayKey(new Date(now));
  const open = debts.filter((d) => !d.settled);
  const paid = debts.filter((d) => d.settled);

  async function run(fn: () => Promise<unknown>) {
    setError('');
    try { await fn(); } catch (e) { setError(errText(e)); }
  }

  return (
    <div className="page">
      <section className="card">
        <h3>Penalty</h3>
        <p><b>{penaltyText(g.rules)}</b> per missed or failed to-do. <span className="muted">{g.rules.penaltyText}</span></p>
        <p className="muted small">Due only keeps the record. Paying happens outside the app; someone else marks it paid.</p>
      </section>
      <section className="card">
        <h3>Who owes</h3>
        <ul className="members">
          {balances.map((b) => (
            <li key={b.uid}>
              <Avatar name={nameOf(g, b.uid)} size={32} />
              <span className="grow">{nameOf(g, b.uid)}<span className="muted small"> · {b.paidCount} paid</span></span>
              <span className={b.owedCount ? 'strong bad-text' : 'muted'}>
                {b.owedCount ? `${formatAmount(g.rules, b.owedAmount)} (${b.owedCount})` : 'Clear'}
              </span>
            </li>
          ))}
        </ul>
      </section>
      {error && <p className="error center">{error}</p>}
      <section className="card">
        <h3>Unpaid · {open.length}</h3>
        {open.length === 0 && <p className="muted small">Nothing owed.</p>}
        <div className="rows">
          {open.map((d) => (
            <div className="row static o-missed" key={d.todoId}>
              <span className="row-main">
                <span className="row-title">{nameOf(g, d.debtorId)} · {d.title}</span>
                <span className="row-sub"><span>{dayLabel(d.day, today)} · {d.why === 'missed' ? 'Missed' : 'Rejected'}</span></span>
              </span>
              {d.debtorId !== me ? (
                <button className="btn small" onClick={() => run(() => markPaid(g.id, d.todoId, d.debtorId, me))}>Mark paid</button>
              ) : (
                <span className="muted small">You owe</span>
              )}
            </div>
          ))}
        </div>
      </section>
      {paid.length > 0 && (
        <section className="card">
          <h3>Paid · {paid.length}</h3>
          <div className="rows">
            {paid.map((d) => (
              <div className="row static o-waiting" key={d.todoId}>
                <span className="row-main">
                  <span className="row-title muted">{nameOf(g, d.debtorId)} · {d.title}</span>
                  <span className="row-sub"><span>{dayLabel(d.day, today)}</span></span>
                </span>
                {d.debtorId !== me && (
                  <button className="link small" onClick={() => run(() => unmarkPaid(g.id, d.todoId))}>Undo</button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// ---------------- Me ----------------

export function MeTab({ g, me, user, todos, now }: TabProps & { user: User }) {
  const s = streak(todos, me, now);
  return (
    <div className="page">
      <section className="card person-head">
        <Avatar name={nameOf(g, me)} size={56} />
        <div className="grow">
          <div className="strong big-name">{nameOf(g, me)}</div>
          <div className="muted small">{user.email}</div>
          <div className="muted small">{s > 0 ? `${s}-day streak` : 'No streak yet'}</div>
        </div>
      </section>
      <section className="card">
        <h3>{g.name}</h3>
        <p className="muted small">The circle (each person is checked by the one before; the first by the last):</p>
        <ol className="circle">
          {g.members.map((m) => <li key={m}>{nameOf(g, m)}{m === me && <span className="muted"> (you)</span>}</li>)}
        </ol>
      </section>
      <PalettePicker />
      <section className="card">
        <h3>Rules · locked</h3>
        <RulesList g={g} />
      </section>
      <section className="card">
        <h3>Add to Home Screen</h3>
        <p className="small muted">
          iPhone: open this site in Safari, tap the Share button, then “Add to Home Screen”.
          Android: Chrome menu, then “Install app”.
        </p>
      </section>
      <AccountActions user={user} groupId={g.id} />
      <LegalLinks className="center" />
    </div>
  );
}
