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
import { locale, t as tr, tn } from '../i18n';
import { LangPicker } from '../components/LangPicker';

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
    <div className="date" aria-label={d.toLocaleDateString(locale(), { weekday: 'long', month: 'long', day: 'numeric' })}>
      <span className="d">{d.getDate()}</span>
      <span className="mo">{d.toLocaleDateString(locale(), { month: 'long' })} <span className="yr">{d.getFullYear()}</span></span>
      <span className="wd">{d.toLocaleDateString(locale(), { weekday: 'long' })}</span>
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
                <div className="strong">{nameOf(g, uid)}<Handle g={g} uid={uid} />{uid === me && <span className="muted"> {tr('(you)')}</span>}</div>
                <div className="muted small">
                  {tr('Checked by {name}', { name: nameOf(g, verifierFor(order, uid)) })}
                  {s > 0 && <> · {tr('{n}-day streak', { n: s })}</>}
                </div>
              </div>
              <div className="progress-num">{done}/{list.length}</div>
            </header>
            {list.length > 0 && (
              <div className="bar"><span style={{ width: `${(done / list.length) * 100}%` }} /></div>
            )}
            {list.length === 0 && <p className="muted small">{tr('No to-dos planned for today.')}</p>}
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
      setError(tr("Today's to-dos must be planned before {time}. Plan for tomorrow instead.", { time: `${g.rules.planByHour}:00` }));
      return;
    }
    if (kind === 'long' && !isValidLongDeadline(longDay, Date.now())) {
      setError(tr('Pick a deadline from tomorrow up to one year ahead.'));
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
        <h3>{tr('Plan a to-do')}</h3>
        <input placeholder={tr('e.g. Run 5 km')} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required />
        <div className="seg">
          <button type="button" className={kind === 'daily' ? 'on' : ''} onClick={() => setKind('daily')}>{tr('Daily')}</button>
          <button type="button" className={kind === 'long' ? 'on' : ''} onClick={() => setKind('long')}>{tr('Long-term')}</button>
        </div>
        {kind === 'daily' ? (
          <div className="seg">
            <button type="button" disabled={!canToday} className={effectiveDay === today ? 'on' : ''} onClick={() => setDay(today)}>
              {canToday ? tr('Today') : tr('Today (closed at {time})', { time: `${g.rules.planByHour}:00` })}
            </button>
            <button type="button" className={effectiveDay === tomorrow ? 'on' : ''} onClick={() => setDay(tomorrow)}>{tr('Tomorrow')}</button>
          </div>
        ) : (
          <label>{tr('Deadline (end of this day)')}
            <input type="date" value={longDay} min={addDays(today, 1)} max={addDays(today, 365)} onChange={(e) => setLongDay(e.target.value)} />
          </label>
        )}
        <p className="muted small">
          {kind === 'daily' ? tr('Proof due by midnight of that day.') : tr('Proof due by the end of the deadline day.')}{' '}
          {tr('Checked by {name}.', { name: nameOf(g, verifierFor(g.members, me)) })} {tr('You can delete a to-do only in the first 10 minutes.')}
        </p>
        {error && <p className="error">{error}</p>}
        <button className="btn primary block" disabled={busy || !title.trim()}>{tr('Add')}</button>
      </form>

      <List title="Today" items={todayList} now={now} open={open} empty={canToday ? tr('Plan before {time}.', { time: `${g.rules.planByHour}:00` }) : tr('Nothing planned for today.')} />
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
      <h3>{tr(title)}</h3>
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
          <div className="muted small">{tr('You check')}</div>
          <div className="strong">{nameOf(g, target)}</div>
        </div>
      </div>
      <section className="card">
        <h3>{tr('Waiting for you')} · {waiting.length}</h3>
        {waiting.length === 0 && <p className="muted small">{tr('All caught up. Proof shows up here when it is sent.')}</p>}
        <p className="muted small">{tr('No answer in 24 hours counts as approved.')}</p>
        <div className="rows">
          {waiting.map((t) => (
            <TodoRow key={t.id} t={t} now={now} onOpen={() => open(t)} sub={<span>{nameOf(g, t.ownerId)} · {t.photoCount === 1 ? tr('1 photo') : tr('{n} photos', { n: t.photoCount })}</span>} />
          ))}
        </div>
      </section>
      {recent.length > 0 && (
        <section className="card">
          <h3>{tr('Recently checked')}</h3>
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
        <h3>{tr('Penalty')}</h3>
        <p>{tn('{amount} per missed or failed to-do.', { amount: <b>{penaltyText(g.rules)}</b> })} <span className="muted">{g.rules.penaltyText}</span></p>
        <p className="muted small">{tr('solid-arity only keeps the record. Paying happens outside the app; someone else marks it paid.')}</p>
      </section>
      <section className="card">
        <h3>{tr('Who owes')}</h3>
        <ul className="members">
          {balances.map((b) => (
            <li key={b.uid}>
              <Avatar name={nameOf(g, b.uid)} size={32} />
              <span className="grow">{nameOf(g, b.uid)}<span className="muted small"> · {tr('{n} paid', { n: b.paidCount })}</span></span>
              <span className={b.owedCount ? 'strong bad-text' : 'muted'}>
                {b.owedCount ? `${formatAmount(g.rules, b.owedAmount)} (${b.owedCount})` : tr('Clear')}
              </span>
            </li>
          ))}
        </ul>
      </section>
      {error && <p className="error center">{error}</p>}
      <section className="card">
        <h3>{tr('Unpaid')} · {open.length}</h3>
        {open.length === 0 && <p className="muted small">{tr('Nothing owed.')}</p>}
        <div className="rows">
          {open.map((d) => (
            <div className="row static o-missed" key={d.todoId}>
              <span className="row-main">
                <span className="row-title">{nameOf(g, d.debtorId)} · {d.title}</span>
                <span className="row-sub"><span>{dayLabel(d.day, today)} · {d.why === 'missed' ? tr('Missed') : tr('Rejected')}</span></span>
              </span>
              {d.debtorId !== me ? (
                <button className="btn small" onClick={() => run(() => markPaid(g.id, d.todoId, d.debtorId, me))}>{tr('Mark paid')}</button>
              ) : (
                <span className="muted small">{tr('You owe')}</span>
              )}
            </div>
          ))}
        </div>
      </section>
      {paid.length > 0 && (
        <section className="card">
          <h3>{tr('Paid')} · {paid.length}</h3>
          <div className="rows">
            {paid.map((d) => (
              <div className="row static o-waiting" key={d.todoId}>
                <span className="row-main">
                  <span className="row-title muted">{nameOf(g, d.debtorId)} · {d.title}</span>
                  <span className="row-sub"><span>{dayLabel(d.day, today)}</span></span>
                </span>
                {d.debtorId !== me && (
                  <button className="link small" onClick={() => run(() => unmarkPaid(g.id, d.todoId))}>{tr('Undo')}</button>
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
          <div className="muted small">{s > 0 ? tr('{n}-day streak', { n: s }) : tr('No streak yet')}</div>
        </div>
      </section>
      <section className="card">
        <h3>{g.name}</h3>
        <p className="muted small">{tr('The circle (each person is checked by the one before; the first by the last):')}</p>
        <ol className="circle">
          {g.members.map((m) => <li key={m}>{nameOf(g, m)}{m === me && <span className="muted"> {tr('(you)')}</span>}</li>)}
        </ol>
      </section>
      <section className="card">
        <h3>{tr('Language')}</h3>
        <LangPicker />
      </section>
      <PalettePicker />
      <section className="card">
        <h3>{tr('Rules · locked')}</h3>
        <RulesList g={g} />
      </section>
      <section className="card">
        <h3>{tr('Add to Home Screen')}</h3>
        <p className="small muted">
          {tr('iPhone: open this site in Safari, tap the Share button, then “Add to Home Screen”.')}{' '}
          {tr('Android: Chrome menu, then “Install app”.')}
        </p>
      </section>
      <AccountActions user={user} groupId={g.id} />
      <LegalLinks className="center" />
    </div>
  );
}
