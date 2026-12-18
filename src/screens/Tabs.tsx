import { FormEvent, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { addTodo, Group, markPaid, setExam, unmarkPaid } from '../data';
import {
  addDays, canPlanFor, circleOf, classStats, computeLedger, dayKey, dday, inRound, roundStart, SUBJECTS, endOfDay, isDone, isFailed, isValidLongDeadline, Kind,
  outcome, personCheckedBy, streak, Todo, verifierFor,
} from '../logic/rules';
import { AccountActions } from '../components/AccountActions';
import { LegalLinks } from '../components/Legal';
import { PalettePicker } from '../components/PalettePicker';
import { Avatar, dayLabel, Icon, Handle, errText, formatAmount, nameOf, penaltyText, RulesList, TodoRow } from '../ui';
import { locale, t as tr, tn } from '../i18n';
import { LangPicker } from '../components/LangPicker';
import { CircleView } from '../components/CircleView';
import { MonthCal } from '../components/MonthCal';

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

function shortDay(key: string) {
  return new Date(key + 'T12:00').toLocaleDateString(locale(), { month: 'short', day: 'numeric' });
}

/** Class: the exam countdown. The teacher can set the next exam (a new 14-day round). */
function ExamCard({ g, me, now }: { g: Group; me: string; now: number }) {
  const isTeacher = g.teacherId === me;
  const today = dayKey(new Date(now));
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [day, setDay] = useState(addDays(today, 14));
  const [error, setError] = useState('');
  const e = g.exam;
  const over = !!e && e.day < today;
  async function save(ev: FormEvent) {
    ev.preventDefault();
    setError('');
    try { await setExam(g.id, { name: name.trim(), day }); setEditing(false); } catch (err) { setError(errText(err)); }
  }
  return (
    <section className="card">
      {e ? (
        <div className="dday">
          <span className="n">{over ? tr('Done') : dday(e.day, now)}</span>
          <span className="grow">
            <span className="strong">{e.name}</span>
            <span className="muted small"> · {shortDay(e.day)}</span>
            <div className="muted small">{tr('This round: {from} – {to}', { from: shortDay(roundStart(e.day)), to: shortDay(e.day) })}</div>
          </span>
        </div>
      ) : <p className="muted small">{tr('No exam set yet.')}</p>}
      {over && !isTeacher && <p className="muted small">{tr('The exam is over. Your teacher sets the next one.')}</p>}
      {isTeacher && !editing && (
        <button className="btn block" style={{ marginTop: 12 }} onClick={() => { setName(''); setEditing(true); }}>
          {over || !e ? tr('Set the next exam') : tr('Change the exam')}
        </button>
      )}
      {isTeacher && editing && (
        <form className="stack" style={{ marginTop: 12 }} onSubmit={save}>
          <label>{tr('Exam name')}<input value={name} required maxLength={40} placeholder={tr('e.g. Midterm')} onChange={(ev) => setName(ev.target.value)} /></label>
          <label>{tr('Exam date')}<input type="date" value={day} min={today} onChange={(ev) => setDay(ev.target.value)} /></label>
          <p className="muted small">{tr('Points start again from 14 days before this exam.')}</p>
          {error && <p className="error">{error}</p>}
          <div className="two">
            <button type="button" className="btn" onClick={() => setEditing(false)}>{tr('Cancel')}</button>
            <button className="btn primary" disabled={!name.trim()}>{tr('Save')}</button>
          </div>
        </form>
      )}
    </section>
  );
}

/** Teacher: one line per student, today and this round. */
function ClassTable({ g, todos, now }: { g: Group; todos: Todo[]; now: number }) {
  const rows = classStats(todos, circleOf(g.members, g.teacherId), now, g.exam?.day);
  return (
    <section className="card">
      <h3>{tr('Class today')}</h3>
      <table className="class-table">
        <thead>
          <tr><th>{tr('Student')}</th><th className="num">{tr('Planned')}</th><th className="num">{tr('Sent')}</th><th className="num">{tr('Done')}</th><th className="num">{tr('Points')}</th><th className="num">{tr('Missed')}</th><th className="num">{tr("Didn't check")}</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.uid}>
              <td>{nameOf(g, r.uid)}</td>
              <td className="num">{r.todayPlanned}</td>
              <td className="num">{r.todaySent}</td>
              <td className="num">{r.todayDone}</td>
              <td className="num">{r.points}</td>
              <td className="num">{r.missed}</td>
              <td className="num">{r.unchecked}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function HomeTab({ g, me, todos, now, open }: TabProps) {
  const today = dayKey(new Date(now));
  const order = circleOf(g.members, g.teacherId);
  const isClass = g.mode === 'class';
  return (
    <div className="page">
      <BigDate now={now} />
      {isClass && <ExamCard g={g} me={me} now={now} />}
      {isClass && g.teacherId === me && <ClassTable g={g} todos={todos} now={now} />}
      {order.length > 1 && (
        <section className="card">
          <h3>{order.includes(me) ? tr('You check {name}', { name: nameOf(g, personCheckedBy(order, me)) }) : tr('Who checks whom')}</h3>
          <CircleView g={g} order={order} me={me} todos={todos} now={now} />
        </section>
      )}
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
  const [note, setNote] = useState('');
  const [kind, setKind] = useState<Kind>('daily');
  const [day, setDay] = useState<string>(canToday ? today : tomorrow);
  const [longDay, setLongDay] = useState(addDays(today, 7));
  const isClass = g.mode === 'class';
  const [subject, setSubject] = useState<string>(SUBJECTS[0]);
  const order = circleOf(g.members, g.teacherId);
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
    const details = note.trim();
    setTitle('');
    setNote('');
    try {
      const d = kind === 'daily' ? effectiveDay : longDay;
      await addTodo(g, me, text, kind, d, endOfDay(d), isClass ? subject : undefined, details || undefined);
    } catch (err) {
      setTitle(text);
      setNote(details);
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <MonthCal g={g} me={me} todos={todos} now={now} open={open} />
      <form className="card stack" onSubmit={add}>
        <h3>{tr('Plan a to-do')}</h3>
        {isClass && (
          <label>{tr('Subject')}
            <select value={subject} onChange={(e) => setSubject(e.target.value)}>
              {SUBJECTS.map((s) => <option key={s} value={s}>{tr(s)}</option>)}
            </select>
          </label>
        )}
        <input placeholder={tr('e.g. Math: 10 pages of the study guide')} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required />
        <textarea className="field-note" rows={2} maxLength={1000} placeholder={tr('Details (optional). You can change these later.')} value={note} onChange={(e) => setNote(e.target.value)} aria-label={tr('Details')} />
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
          {tr('Checked by {name}.', { name: nameOf(g, verifierFor(order, me)) })} {tr('You can delete a to-do only in the first 10 minutes.')}
        </p>
        {error && <p className="error">{error}</p>}
        <button className="btn primary block" disabled={busy || !title.trim()}><Icon name="plus" size={20} />{tr('Add')}</button>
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
  const target = personCheckedBy(circleOf(g.members, g.teacherId), me);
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

/** The group fund: everything paid so far, what is still to come, and who paid the most. */
function FundCard({ g, balances }: { g: Group; balances: { uid: string; owedAmount: number; paidAmount: number }[] }) {
  const paid = balances.reduce((s, b) => s + b.paidAmount, 0);
  const due = balances.reduce((s, b) => s + b.owedAmount, 0);
  const rank = balances.filter((b) => b.paidAmount > 0).sort((a, b) => b.paidAmount - a.paidAmount);
  const top = rank[0]?.paidAmount || 1;
  return (
    <section className="card fund">
      <h3>{tr('Group fund')}</h3>
      <div className="big-money">{formatAmount(g.rules, paid)}</div>
      {due > 0 && <p className="muted small">{tr('{amount} still to come', { amount: formatAmount(g.rules, due) })}</p>}
      <h3 style={{ marginTop: 18 }}>{tr('Who paid the most')}</h3>
      {rank.length === 0 ? <p className="muted small">{tr('Nobody has paid yet.')}</p> : (
        <ol className="paid-rank">
          {rank.map((b, i) => (
            <li key={b.uid}>
              <span className="muted small">{i + 1}</span>
              <span>{nameOf(g, b.uid)}</span>
              <span>{formatAmount(g.rules, b.paidAmount)}</span>
              <span className="bar"><span className={`k${i % 5}`} style={{ width: `${(b.paidAmount / top) * 100}%` }} /></span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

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
      </section>
      <FundCard g={g} balances={balances} />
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
                <span className="row-sub"><span>{dayLabel(d.day, today)} · {d.why === 'missed' ? tr('Missed') : d.why === 'unchecked' ? tr("Didn't check") : tr('Rejected')}</span></span>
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
        {g.teacherId && <p className="small">{tr('Teacher: {name}', { name: nameOf(g, g.teacherId) })}</p>}
        <p className="muted small">{tr('The circle (each person is checked by the one before; the first by the last):')}</p>
        <CircleView g={g} order={circleOf(g.members, g.teacherId)} me={me} todos={todos} now={now} />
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

// ---------------- Points (class) ----------------

export function PointsTab({ g, me, todos, now }: TabProps) {
  const rows = classStats(todos, circleOf(g.members, g.teacherId), now, g.exam?.day);
  const today = dayKey(new Date(now));
  const recent = todos
    .filter((t) => inRound(t, g.exam?.day) && (isDone(outcome(t, now)) || isFailed(outcome(t, now))))
    .sort((a, b) => b.deadline - a.deadline)
    .slice(0, 20);
  return (
    <div className="page">
      <section className="card">
        <h3>{tr('Points')}{g.exam && <span className="muted small"> · {g.exam.name}</span>}</h3>
        <p className="muted small">{tr('Each approved to-do earns 1 point. Missed or failed to-dos are recorded. Your teacher sees both.')}</p>
        <ul className="members">
          {rows.map((r, i) => (
            <li key={r.uid}>
              <span className="muted small" style={{ width: 22 }}>{i + 1}</span>
              <Avatar name={nameOf(g, r.uid)} size={32} />
              <span className="grow">{nameOf(g, r.uid)}{r.uid === me && <span className="muted"> {tr('(you)')}</span>}
                {r.missed > 0 && <span className="muted small"> · {tr('{n} missed', { n: r.missed })}</span>}</span>
              <span className="strong">{r.points}</span>
            </li>
          ))}
        </ul>
      </section>
      {recent.length > 0 && (
        <section className="card">
          <h3>{tr('Recent')}</h3>
          <div className="rows">
            {recent.map((t) => {
              const ok = isDone(outcome(t, now));
              return (
                <div className={`row static o-${ok ? 'approved' : 'missed'}`} key={t.id}>
                  <span className="row-main">
                    <span className="row-title">{nameOf(g, t.ownerId)} · {t.subject && <span className="subject">{tr(t.subject)}</span>}{t.title}</span>
                    <span className="row-sub"><span>{dayLabel(t.day, today)}</span></span>
                  </span>
                  <span className="strong">{ok ? '+1' : '0'}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
