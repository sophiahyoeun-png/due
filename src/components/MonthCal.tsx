import { useState } from 'react';
import { Group } from '../data';
import { dayKey, isDone, isFailed, Outcome, outcome, Todo } from '../logic/rules';
import { useHiddenPhotos, usePhotos } from '../hooks';
import { TodoRow } from '../ui';
import { locale, t as tr } from '../i18n';

/** This month as dots. Tap today or a past day to see that day's to-dos, each with its own photos. */
export function MonthCal({ g, me, todos, now, open }: { g: Group; me: string; todos: Todo[]; now: number; open: (t: Todo) => void }) {
  const [pick, setPick] = useState<string | null>(null);
  const d = new Date(now);
  const y = d.getFullYear(), mo = d.getMonth(), today = d.getDate();
  const first = (new Date(y, mo, 1).getDay() + 6) % 7;
  const days = new Date(y, mo + 1, 0).getDate();
  const wd = (d.getDay() + 6) % 7;
  const by: Record<string, Outcome[]> = {};
  for (const t of todos) if (t.ownerId === me && t.kind === 'daily') (by[t.day] ||= []).push(outcome(t, now));
  // Monday-first narrow weekday names in the user's language.
  const monday = new Date(2024, 0, 1);
  const heads = Array.from({ length: 7 }, (_, i) =>
    new Date(monday.getTime() + i * 86400000).toLocaleDateString(locale(), { weekday: 'narrow' }));

  const cells = [];
  for (let i = 0; i < first; i++) cells.push(<i key={'x' + i} className="x" />);
  for (let k = 1; k <= days; k++) {
    const key = dayKey(new Date(y, mo, k));
    const os = by[key];
    const cls = [
      os?.length && os.every(isDone) ? 'done' : os?.some(isFailed) ? 'bad' : '',
      k === today ? 'today' : '',
      pick === key ? 'sel' : '',
    ].join(' ');
    const label = new Date(y, mo, k).toLocaleDateString(locale(), { month: 'long', day: 'numeric' });
    cells.push(k <= today
      ? <button key={key} type="button" className={cls} aria-label={label} aria-pressed={pick === key} onClick={() => setPick(pick === key ? null : key)} />
      : <i key={key} className={cls} />);
  }

  return (
    <section className="card">
      <div className="cal">
        {heads.map((h, i) => <span key={i} className={'h' + (i === wd ? ' t' : '')}>{h}</span>)}
        {cells}
      </div>
      <div className="cal-key">
        <span><i className="done" />{tr('All done')}</span>
        <span><i className="bad" />{tr('Not finished')}</span>
        <span><i className="today" />{tr('Today')}</span>
      </div>
      {pick && <DayAlbum g={g} me={me} day={pick} todos={todos} now={now} open={open} />}
    </section>
  );
}

function DayAlbum({ g, me, day, todos, now, open }: { g: Group; me: string; day: string; todos: Todo[]; now: number; open: (t: Todo) => void }) {
  const items = todos.filter((t) => t.ownerId === me && t.day === day).sort((a, b) => a.deadline - b.deadline);
  const done = items.filter((t) => isDone(outcome(t, now))).length;
  const { hidden } = useHiddenPhotos();
  return (
    <div className="day-album">
      <div className="day-head">
        <h3>{new Date(day + 'T12:00').toLocaleDateString(locale(), { month: 'long', day: 'numeric' })}</h3>
        {items.length > 0 && <span className="muted">{done}/{items.length}</span>}
      </div>
      {items.length === 0 && <p className="muted small">{tr('Nothing this day.')}</p>}
      {items.map((t) => (
        <div className="day-set" key={t.id}>
          <TodoRow t={t} now={now} onOpen={() => open(t)} />
          <TodoPhotos g={g} t={t} hidden={hidden} open={open} />
        </div>
      ))}
    </div>
  );
}

function TodoPhotos({ g, t, hidden, open }: { g: Group; t: Todo; hidden: Set<string>; open: (t: Todo) => void }) {
  const photos = usePhotos(g.id, t.photoCount ? t.id : null);
  const list = (photos ?? []).filter((p) => !hidden.has(p.id));
  if (list.length === 0) return null;
  return (
    <div className="photo-grid">
      {list.map((p) => (
        <div className="photo" key={p.id}>
          <img src={p.data} alt={t.title} onClick={() => open(t)} />
        </div>
      ))}
    </div>
  );
}
