import { describe, expect, it } from 'vitest';
import {
  AUTO_APPROVE_MS, GRACE_MS, HOUR, MAX_PHOTO_CHARS, Todo,
  addDays, canDecide, canDelete, canPlanFor, canStartGroup, canSubmit, computeLedger, currentRound,
  dayKey, endOfDay, isValidLongDeadline, makeInviteCode, nextDeadline, outcome, personCheckedBy,
  photoTooBig, streak, verifierFor, verifierMap, circleOf, dday, roundStart, inRound, classStats, isUnchecked, achievement, UNCHECKED_SINCE,
} from './rules';

const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();

function todo(p: Partial<Todo> = {}): Todo {
  return {
    id: 't1', ownerId: 'a', verifierId: 'd', title: 'Gym', kind: 'daily', day: '2026-12-17',
    deadline: endOfDay('2026-12-17'), status: 'planned', round: 1, photoCount: 0,
    createdAt: at(2026, 12, 17, 8), ...p,
  };
}

describe('circle of verification', () => {
  const order = ['a', 'b', 'c', 'd'];
  it('each person is checked by the previous one', () => {
    expect(verifierFor(order, 'b')).toBe('a');
    expect(verifierFor(order, 'c')).toBe('b');
  });
  it('the first person is checked by the last one', () => {
    expect(verifierFor(order, 'a')).toBe('d');
  });
  it('personCheckedBy is the other direction', () => {
    expect(personCheckedBy(order, 'd')).toBe('a');
    expect(personCheckedBy(order, 'a')).toBe('b');
  });
  it('map covers everyone and nobody checks themself', () => {
    const map = verifierMap(['a', 'b', 'c']);
    expect(map).toEqual({ a: 'c', b: 'a', c: 'b' });
    for (const [k, v] of Object.entries(map)) expect(k).not.toBe(v);
  });
  it('throws for a non-member', () => {
    expect(() => verifierFor(order, 'z')).toThrow();
  });
});

describe('starting a group', () => {
  it('needs 2-40 members who all signed', () => {
    expect(canStartGroup(['a'], { a: true })).toBe(false);
    expect(canStartGroup(['a', 'b'], { a: true })).toBe(false);
    expect(canStartGroup(['a', 'b'], { a: true, b: true })).toBe(true);
    expect(canStartGroup(['a', 'b', 'c'], { a: true, b: true, c: true })).toBe(true);
    const many = (n: number) => Array.from({ length: n }, (_, i) => 'u' + i);
    const all = (m: string[]) => Object.fromEntries(m.map((x) => [x, true]));
    expect(canStartGroup(many(40), all(many(40)))).toBe(true);
    expect(canStartGroup(many(41), all(many(41)))).toBe(false);
  });
});

describe('days and deadlines', () => {
  it('daily deadline is the midnight after the day', () => {
    expect(endOfDay('2026-12-17')).toBe(at(2026, 12, 18));
    expect(endOfDay('2026-12-31')).toBe(at(2027, 1, 1));
  });
  it('dayKey / addDays', () => {
    expect(dayKey(new Date(at(2026, 3, 5, 23, 59)))).toBe('2026-03-05');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
  });
  it('today can be planned only before the plan-by hour; tomorrow any time', () => {
    expect(canPlanFor('2026-12-17', at(2026, 12, 17, 9, 59), 10)).toBe(true);
    expect(canPlanFor('2026-12-17', at(2026, 12, 17, 10, 0), 10)).toBe(false);
    expect(canPlanFor('2026-12-18', at(2026, 12, 17, 23, 0), 10)).toBe(true);
    expect(canPlanFor('2026-12-19', at(2026, 12, 17, 9), 10)).toBe(false);
    expect(canPlanFor('2026-12-16', at(2026, 12, 17, 9), 10)).toBe(false);
  });
  it('long-term deadline must be a future day within a year', () => {
    const now = at(2026, 12, 17, 12);
    expect(isValidLongDeadline('2026-12-17', now)).toBe(false);
    expect(isValidLongDeadline('2026-12-18', now)).toBe(true);
    expect(isValidLongDeadline('2027-12-17', now)).toBe(true);
    expect(isValidLongDeadline('2027-12-18', now)).toBe(false);
  });
});

describe('status machine', () => {
  it('planned is open before the deadline and missed after', () => {
    const t = todo();
    expect(outcome(t, t.deadline - 1)).toBe('open');
    expect(outcome(t, t.deadline)).toBe('missed');
    expect(canSubmit(t, t.deadline - 1)).toBe(true);
    expect(canSubmit(t, t.deadline)).toBe(false);
  });

  it('submitted waits up to 24h, then auto-approves', () => {
    const s = at(2026, 12, 17, 20);
    const t = todo({ status: 'submitted', submittedAt: s, photoCount: 2 });
    expect(outcome(t, s + AUTO_APPROVE_MS - 1)).toBe('waiting');
    expect(outcome(t, s + AUTO_APPROVE_MS)).toBe('auto_approved');
    expect(canDecide(t, 'd', s + 1000)).toBe(true);
    expect(canDecide(t, 'd', s + AUTO_APPROVE_MS)).toBe(false);
    expect(canDecide(t, 'b', s + 1000)).toBe(false); // not the verifier
    expect(canDecide({ ...t, verifierId: 'a' }, 'a', s + 1000)).toBe(true);
  });

  it('a late submit is still judged by the submit time, not the deadline', () => {
    const s = at(2026, 12, 17, 23, 59);
    const t = todo({ status: 'submitted', submittedAt: s });
    expect(outcome(t, t.deadline + HOUR)).toBe('waiting');
  });

  it('rejected once gives one resubmit within 6h', () => {
    const d = at(2026, 12, 18, 9);
    const t = todo({ status: 'rejected', round: 1, submittedAt: d - HOUR, decidedAt: d, reason: 'blurry' });
    expect(outcome(t, d + GRACE_MS - 1)).toBe('can_resubmit');
    expect(canSubmit(t, d + GRACE_MS - 1)).toBe(true); // even after the original deadline
    expect(currentRound(t)).toBe(2);
    expect(outcome(t, d + GRACE_MS)).toBe('failed');
    expect(canSubmit(t, d + GRACE_MS)).toBe(false);
  });

  it('second rejection fails right away', () => {
    const t = todo({ status: 'rejected', round: 2, decidedAt: at(2026, 12, 18, 12) });
    expect(outcome(t, at(2026, 12, 18, 12, 1))).toBe('failed');
    expect(canSubmit(t, at(2026, 12, 18, 12, 1))).toBe(false);
  });

  it('resubmitted proof waits for the verifier again and can auto-approve', () => {
    const s = at(2026, 12, 18, 13);
    const t = todo({ status: 'submitted', round: 2, submittedAt: s });
    expect(outcome(t, s + 1)).toBe('waiting');
    expect(outcome(t, s + AUTO_APPROVE_MS)).toBe('auto_approved');
  });

  it('approved stays approved', () => {
    expect(outcome(todo({ status: 'approved' }), at(2030, 1, 1))).toBe('approved');
  });

  it('pending server time counts as waiting / can_resubmit', () => {
    expect(outcome(todo({ status: 'submitted', submittedAt: null }), 0)).toBe('waiting');
    expect(outcome(todo({ status: 'rejected', decidedAt: null }), 0)).toBe('can_resubmit');
  });

  it('nextDeadline shows the clock that matters', () => {
    const t = todo();
    expect(nextDeadline(t, t.createdAt)).toBe(t.deadline);
    const s = at(2026, 12, 17, 20);
    expect(nextDeadline(todo({ status: 'submitted', submittedAt: s }), s)).toBe(s + AUTO_APPROVE_MS);
    expect(nextDeadline(todo({ status: 'approved' }), s)).toBeNull();
  });

  it('delete only for the owner, only while planned, only for 10 minutes', () => {
    const t = todo();
    expect(canDelete(t, 'a', t.createdAt + 60_000)).toBe(true);
    expect(canDelete(t, 'b', t.createdAt + 60_000)).toBe(false);
    expect(canDelete(t, 'a', t.createdAt + 11 * 60_000)).toBe(false);
    expect(canDelete({ ...t, status: 'submitted' }, 'a', t.createdAt + 60_000)).toBe(false);
  });
});

describe('photos', () => {
  it('rejects photos over 700,000 characters', () => {
    expect(photoTooBig('x'.repeat(MAX_PHOTO_CHARS))).toBe(false);
    expect(photoTooBig('x'.repeat(MAX_PHOTO_CHARS + 1))).toBe(true);
  });
});

describe('ledger', () => {
  const penalty = { amount: 5000, unit: '₩', text: 'into the trip fund' };
  const now = at(2026, 12, 20, 12);
  const todos: Todo[] = [
    todo({ id: 'm1', ownerId: 'a', day: '2026-12-17' }), // missed
    todo({ id: 'f1', ownerId: 'b', status: 'rejected', round: 2, decidedAt: at(2026, 12, 18) }), // failed
    todo({ id: 'g1', ownerId: 'b', status: 'rejected', round: 1, decidedAt: at(2026, 12, 18) }), // grace over -> failed
    todo({ id: 'ok', ownerId: 'c', status: 'approved' }),
    todo({ id: 'auto', ownerId: 'c', status: 'submitted', submittedAt: at(2026, 12, 17, 20) }),
    todo({ id: 'open', ownerId: 'a', day: '2026-12-20', deadline: endOfDay('2026-12-20') }),
  ];

  it('counts missed and failed to-dos as debts, nothing else', () => {
    const { debts } = computeLedger(todos, now, ['a', 'b', 'c'], penalty, new Set());
    expect(debts.map((d) => d.todoId).sort()).toEqual(['f1', 'g1', 'm1']);
    expect(debts.find((d) => d.todoId === 'm1')!.why).toBe('missed');
  });

  it('sums open debts per member and respects settled ones', () => {
    const { balances } = computeLedger(todos, now, ['a', 'b', 'c'], penalty, new Set(['f1']));
    const by = Object.fromEntries(balances.map((b) => [b.uid, b]));
    expect(by.a).toMatchObject({ owedCount: 1, owedAmount: 5000, paidCount: 0 });
    expect(by.b).toMatchObject({ owedCount: 1, owedAmount: 5000, paidCount: 1 });
    expect(by.c).toMatchObject({ owedCount: 0, owedAmount: 0, paidCount: 0 });
  });
});

describe('streak', () => {
  it('counts full days in a row', () => {
    const now = at(2026, 12, 20, 11);
    const list: Todo[] = [
      todo({ id: '1', day: '2026-12-17', status: 'approved' }),
      todo({ id: '2', day: '2026-12-18', status: 'approved' }),
      todo({ id: '3', day: '2026-12-19', status: 'approved' }),
      todo({ id: '4', day: '2026-12-19', status: 'submitted', submittedAt: at(2026, 12, 19, 10) }), // auto-approved by now
      todo({ id: '5', day: '2026-12-16', deadline: endOfDay('2026-12-16') }), // missed: breaks it
    ];
    expect(streak(list, 'a', now)).toBe(3);
    expect(streak(list, 'b', now)).toBe(0);
  });
});

describe('invite code', () => {
  it('is 6 easy-to-read characters', () => {
    expect(makeInviteCode()).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  });
});

describe('class mode', () => {
  it('the teacher is not in the circle', () => {
    expect(circleOf(['t', 'a', 'b'], 't')).toEqual(['a', 'b']);
    expect(circleOf(['a', 'b'], undefined)).toEqual(['a', 'b']);
  });

  it('a class starts with 2 students plus the teacher, everyone signed', () => {
    const all = { t: true, a: true, b: true };
    expect(canStartGroup(['t', 'a', 'b'], all, 't')).toBe(true);
    expect(canStartGroup(['t', 'a'], { t: true, a: true }, 't')).toBe(false);
    expect(canStartGroup(['t', 'a', 'b'], { a: true, b: true }, 't')).toBe(false);
  });

  it('counts down to the exam', () => {
    expect(dday('2026-12-31', at(2026, 12, 17, 23))).toBe('D-14');
    expect(dday('2026-12-17', at(2026, 12, 17, 9))).toBe('D-Day');
    expect(dday('2026-12-15', at(2026, 12, 17, 9))).toBe('D+2');
  });

  it('a round runs from D-14 to D-Day', () => {
    expect(roundStart('2026-12-31')).toBe('2026-12-17');
    expect(inRound(todo({ day: '2026-12-16' }), '2026-12-31')).toBe(false);
    expect(inRound(todo({ day: '2026-12-17' }), '2026-12-31')).toBe(true);
    expect(inRound(todo({ day: '2027-01-01' }), '2026-12-31')).toBe(false);
    expect(inRound(todo({ day: '2020-01-01' }), null)).toBe(true);
  });

  it('points: approved to-dos in this round, best first', () => {
    const now = at(2026, 12, 20, 12);
    const todos = [
      todo({ id: '1', ownerId: 'a', day: '2026-12-19', status: 'approved' }),
      todo({ id: '2', ownerId: 'b', day: '2026-12-19', status: 'approved' }),
      todo({ id: '3', ownerId: 'b', day: '2026-12-18', status: 'approved' }),
      todo({ id: '4', ownerId: 'a', day: '2026-12-19', status: 'planned' }), // missed
      todo({ id: '5', ownerId: 'b', day: '2026-12-01', status: 'approved' }), // last round
      todo({ id: '6', ownerId: 'a', day: '2026-12-20', status: 'planned', deadline: endOfDay('2026-12-20') }),
    ];
    const s = classStats(todos, ['a', 'b'], now, '2026-12-31');
    expect(s.map((r) => [r.uid, r.points, r.missed])).toEqual([['b', 2, 0], ['a', 1, 1]]);
    expect(s[1].todayPlanned).toBe(1);
    expect(s[1].todaySent).toBe(0);
  });
});

describe('checking is a duty', () => {
  const sent = Date.UTC(2026, 11, 19, 12);
  it('proof left unchecked for 24h costs the checker', () => {
    const t = todo({ ownerId: 'b', verifierId: 'a', status: 'submitted', submittedAt: sent, photoCount: 1 });
    expect(isUnchecked(t, sent + 23 * HOUR)).toBe(false);
    expect(isUnchecked(t, sent + 25 * HOUR)).toBe(true);
    const { debts } = computeLedger([t], sent + 25 * HOUR, ['a', 'b'], { amount: 5000, unit: '₩', text: '' }, new Set());
    expect(debts.map((d) => [d.debtorId, d.why])).toEqual([['a', 'unchecked']]);
  });
  it('older proof (before the rule) does not count', () => {
    const t = todo({ status: 'submitted', submittedAt: UNCHECKED_SINCE - HOUR, photoCount: 1 });
    expect(isUnchecked(t, UNCHECKED_SINCE + 48 * HOUR)).toBe(false);
  });
  it('track record counts only finished to-dos', () => {
    const now = Date.UTC(2026, 11, 25, 12);
    const todos = [
      todo({ id: '1', status: 'approved' }),
      todo({ id: '2', status: 'approved' }),
      todo({ id: '3', status: 'planned', deadline: now - HOUR }), // missed
      todo({ id: '4', status: 'planned', deadline: now + HOUR }), // still open: left out
      todo({ id: '5', status: 'submitted', submittedAt: now - HOUR }), // waiting: left out
    ];
    expect(achievement(todos, 'a', now)).toEqual({ done: 2, total: 3, pct: 67, unchecked: 0 });
    expect(achievement([], 'a', now).pct).toBeNull();
  });
});
