// Pure rules logic for "Due". No Firebase here: only plain data in, plain data out.
// All times are milliseconds since 1970 (like Date.now()).

export const HOUR = 60 * 60 * 1000;
export const AUTO_APPROVE_MS = 24 * HOUR; // verifier has 24h, then auto-approve
export const GRACE_MS = 6 * HOUR; // one resubmit allowed within 6h of a rejection
export const DELETE_WINDOW_MS = 10 * 60 * 1000; // a to-do can be deleted for 10 min after creating (typo fix)
export const MAX_PHOTO_CHARS = 700_000;
export const MIN_MEMBERS = 2;
export const MAX_MEMBERS = 40;

export type Kind = 'daily' | 'long';
export type StoredStatus = 'planned' | 'submitted' | 'approved' | 'rejected';

export interface Todo {
  id: string;
  ownerId: string;
  verifierId: string;
  title: string;
  kind: Kind;
  day: string; // 'YYYY-MM-DD' (planned day for daily; deadline day for long-term)
  deadline: number;
  status: StoredStatus;
  round: 1 | 2;
  photoCount: number;
  createdAt: number;
  submittedAt?: number | null;
  decidedAt?: number | null;
  reason?: string;
  subject?: string; // class mode: which subject (key from SUBJECTS)
  note?: string; // details the owner can edit any time
}

/** What a to-do really is right now, after applying deadlines and timers. */
export type Outcome =
  | 'open' // planned, deadline not passed: needs proof
  | 'waiting' // proof sent, verifier has not answered yet
  | 'approved'
  | 'auto_approved' // verifier did not answer in 24h
  | 'can_resubmit' // rejected once, inside the 6h grace window
  | 'missed' // no proof before the deadline
  | 'failed'; // rejected and no (more) resubmit

export interface Penalty {
  amount: number; // per failed to-do
  unit: string; // e.g. "₩", "$", "coffees"
  text: string; // what was agreed, in words
}

// ---------- circle of verification ----------

/** The person who checks `uid`: the previous one in the order. */
export function verifierFor(order: string[], uid: string): string {
  const n = order.length;
  const i = order.indexOf(uid);
  if (i < 0) throw new Error('not a member');
  return order[(i - 1 + n) % n];
}

/** The person `uid` checks: the next one in the order. */
export function personCheckedBy(order: string[], uid: string): string {
  const n = order.length;
  const i = order.indexOf(uid);
  if (i < 0) throw new Error('not a member');
  return order[(i + 1) % n];
}

/** Map of member -> their verifier. Stored on the group when it starts. */
export function verifierMap(order: string[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const uid of order) map[uid] = verifierFor(order, uid);
  return map;
}

/** Who is in the checking circle: everyone, except a class's teacher (who only watches). */
export function circleOf(members: string[], teacherId?: string | null): string[] {
  return teacherId ? members.filter((m) => m !== teacherId) : members;
}

/** At least 2 in the circle (at most 40) and every member signed, the teacher too. */
export function canStartGroup(members: string[], signatures: Record<string, boolean>, teacherId?: string | null): boolean {
  const circle = circleOf(members, teacherId);
  return (
    circle.length >= MIN_MEMBERS &&
    circle.length <= MAX_MEMBERS &&
    members.every((m) => signatures[m] === true)
  );
}

// ---------- class mode: exam prep ----------

export const SUBJECTS = ['Korean', 'Math', 'English', 'Science', 'Social studies', 'History', 'Other'] as const;

/** "D-23", "D-Day" or "D+2" for an exam on `examDay` ('YYYY-MM-DD'). */
export function dday(examDay: string, now: number): string {
  const diff = Math.round((parseDayKey(examDay).getTime() - parseDayKey(dayKey(new Date(now))).getTime()) / (24 * HOUR));
  if (diff === 0) return 'D-Day';
  return diff > 0 ? `D-${diff}` : `D+${-diff}`;
}

export interface StudentStats {
  uid: string;
  points: number; // approved to-dos (by the checker or automatically)
  missed: number; // missed or failed to-dos
  unchecked: number; // proof this student should have checked but let auto-approve (-1 point each)
  todayPlanned: number;
  todaySent: number; // proof sent today (waiting or already decided)
  todayDone: number;
}

/** Checking is a duty: a to-do that auto-approved because the checker never answered
 *  counts against the checker. Only proof sent after this rule started counts. */
export const UNCHECKED_SINCE = Date.UTC(2026, 11, 18, 12);
export function isUnchecked(t: Todo, now: number): boolean {
  return outcome(t, now) === 'auto_approved' && (t.submittedAt ?? 0) >= UNCHECKED_SINCE;
}

/** Track record: of the to-dos that are finished (done or failed), how many were done.
 *  To-dos still open or waiting for a check are left out. */
export function achievement(todos: Todo[], uid: string, now: number) {
  let done = 0;
  let total = 0;
  for (const t of todos) {
    if (t.ownerId !== uid) continue;
    const o = outcome(t, now);
    if (isDone(o)) { done++; total++; } else if (isFailed(o)) total++;
  }
  const unchecked = todos.filter((t) => t.verifierId === uid && isUnchecked(t, now)).length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : null, unchecked };
}

/** A class works in rounds: from D-14 up to and including the exam day (D-Day). */
export const ROUND_DAYS = 14;
export function roundStart(examDay: string): string {
  return addDays(examDay, -ROUND_DAYS);
}
export function inRound(t: Todo, examDay?: string | null): boolean {
  return !examDay || (t.day >= roundStart(examDay) && t.day <= examDay);
}

/** One row per student for the teacher's overview and the points table, best first.
 *  With an exam day, only that exam's 14-day round counts. */
export function classStats(todos: Todo[], circle: string[], now: number, examDay?: string | null): StudentStats[] {
  const today = dayKey(new Date(now));
  return circle
    .map((uid) => {
      const mine = todos.filter((t) => t.ownerId === uid && inRound(t, examDay));
      const unchecked = todos.filter((t) => t.verifierId === uid && inRound(t, examDay) && isUnchecked(t, now)).length;
      const todays = mine.filter((t) => t.kind === 'daily' && t.day === today);
      return {
        uid,
        points: mine.filter((t) => isDone(outcome(t, now))).length - unchecked,
        unchecked,
        missed: mine.filter((t) => isFailed(outcome(t, now))).length,
        todayPlanned: todays.length,
        todaySent: todays.filter((t) => t.status !== 'planned' || isDone(outcome(t, now))).length,
        todayDone: todays.filter((t) => isDone(outcome(t, now))).length,
      };
    })
    .sort((a, b) => b.points - a.points || a.missed - b.missed);
}

// ---------- days and deadlines (local time of the device) ----------

export function dayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Midnight at the END of the given day (= start of the next day). */
export function endOfDay(key: string): number {
  const d = parseDayKey(key);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
}

export function addDays(key: string, days: number): string {
  const d = parseDayKey(key);
  return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days));
}

/** Daily to-dos for TODAY can be added only before the "plan by" hour. Tomorrow is always open. */
export function canPlanFor(dayToPlan: string, now: number, planByHour: number): boolean {
  const today = dayKey(new Date(now));
  if (dayToPlan === addDays(today, 1)) return true;
  if (dayToPlan === today) return new Date(now).getHours() < planByHour;
  return false;
}

/** Long-term deadline must be a future day (tomorrow or later), up to ~1 year. */
export function isValidLongDeadline(dayToEnd: string, now: number): boolean {
  const today = dayKey(new Date(now));
  return dayToEnd > today && dayToEnd <= addDays(today, 365);
}

// ---------- status machine ----------

export function outcome(t: Todo, now: number): Outcome {
  switch (t.status) {
    case 'planned':
      return now < t.deadline ? 'open' : 'missed';
    case 'submitted':
      if (t.submittedAt == null) return 'waiting';
      return now < t.submittedAt + AUTO_APPROVE_MS ? 'waiting' : 'auto_approved';
    case 'approved':
      return 'approved';
    case 'rejected':
      if (t.round === 2) return 'failed';
      if (t.decidedAt == null) return 'can_resubmit';
      return now < t.decidedAt + GRACE_MS ? 'can_resubmit' : 'failed';
  }
}

export function isDone(o: Outcome): boolean {
  return o === 'approved' || o === 'auto_approved';
}

export function isFailed(o: Outcome): boolean {
  return o === 'missed' || o === 'failed';
}

/** Owner may add photos / submit now? */
export function canSubmit(t: Todo, now: number): boolean {
  const o = outcome(t, now);
  return o === 'open' || o === 'can_resubmit';
}

/** Which proof round new photos belong to. */
export function currentRound(t: Todo): 1 | 2 {
  return t.status === 'rejected' ? 2 : t.round;
}

/** Verifier may approve / reject now? */
export function canDecide(t: Todo, uid: string, now: number): boolean {
  return t.verifierId === uid && outcome(t, now) === 'waiting';
}

export function canDelete(t: Todo, uid: string, now: number): boolean {
  return t.ownerId === uid && t.status === 'planned' && now < t.createdAt + DELETE_WINDOW_MS;
}

/** When the current step ends (for countdowns), or null. */
export function nextDeadline(t: Todo, now: number): number | null {
  const o = outcome(t, now);
  if (o === 'open') return t.deadline;
  if (o === 'waiting' && t.submittedAt != null) return t.submittedAt + AUTO_APPROVE_MS;
  if (o === 'can_resubmit' && t.decidedAt != null) return t.decidedAt + GRACE_MS;
  return null;
}

export function photoTooBig(dataUrl: string): boolean {
  return dataUrl.length > MAX_PHOTO_CHARS;
}

// ---------- ledger ----------

export interface Debt {
  todoId: string;
  debtorId: string;
  title: string;
  day: string;
  why: 'missed' | 'failed' | 'unchecked'; // unchecked: the checker let it auto-approve
  amount: number;
  settled: boolean;
}

export interface Balance {
  uid: string;
  owedCount: number; // unpaid penalties
  owedAmount: number;
  paidCount: number;
  paidAmount: number; // what this person has paid into the group fund
}

export function computeLedger(
  todos: Todo[],
  now: number,
  members: string[],
  penalty: Penalty,
  settledTodoIds: Set<string>,
): { debts: Debt[]; balances: Balance[] } {
  const debts: Debt[] = [];
  for (const t of todos) {
    const o = outcome(t, now);
    if (isUnchecked(t, now)) {
      debts.push({ todoId: t.id, debtorId: t.verifierId, title: t.title, day: t.day, why: 'unchecked', amount: penalty.amount, settled: settledTodoIds.has(t.id) });
      continue;
    }
    if (!isFailed(o)) continue;
    debts.push({
      todoId: t.id,
      debtorId: t.ownerId,
      title: t.title,
      day: t.day,
      why: o as 'missed' | 'failed',
      amount: penalty.amount,
      settled: settledTodoIds.has(t.id),
    });
  }
  debts.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
  const balances: Balance[] = members.map((uid) => {
    const mine = debts.filter((d) => d.debtorId === uid);
    const open = mine.filter((d) => !d.settled);
    return {
      uid,
      owedCount: open.length,
      owedAmount: open.reduce((s, d) => s + d.amount, 0),
      paidCount: mine.length - open.length,
      paidAmount: mine.filter((d) => d.settled).reduce((s, d) => s + d.amount, 0),
    };
  });
  return { debts, balances };
}

// ---------- streak (for later) ----------

/** Days in a row (ending yesterday or today) where every daily to-do of `uid` was done. */
export function streak(todos: Todo[], uid: string, now: number): number {
  const byDay = new Map<string, Outcome[]>();
  for (const t of todos) {
    if (t.ownerId !== uid || t.kind !== 'daily') continue;
    const list = byDay.get(t.day) ?? [];
    list.push(outcome(t, now));
    byDay.set(t.day, list);
  }
  const allDone = (key: string) => {
    const list = byDay.get(key);
    return !!list && list.length > 0 && list.every(isDone);
  };
  const today = dayKey(new Date(now));
  let key = allDone(today) ? today : addDays(today, -1);
  let count = 0;
  while (allDone(key)) {
    count++;
    key = addDays(key, -1);
  }
  return count;
}

export function makeInviteCode(random: () => number = Math.random): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[Math.floor(random() * chars.length)];
  return s;
}
