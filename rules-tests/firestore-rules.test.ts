// Tests for firestore.rules. Run with: npm run test:rules  (needs Java; starts the Firestore emulator)
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';

const FV = firebase.firestore.FieldValue;
const TS = firebase.firestore.Timestamp;
const now = () => FV.serverTimestamp();
const inHours = (h: number) => TS.fromMillis(Date.now() + h * 3600_000);

let env: RulesTestEnvironment;
const db = (uid: string) => env.authenticatedContext(uid, { email_verified: true }).firestore();
const unconfirmed = (uid: string) => env.authenticatedContext(uid, { email_verified: false }).firestore();
const G = 'g1';
const rules = { penaltyAmount: 5000, penaltyUnit: '₩', penaltyText: 'into the trip fund', planByHour: 10 };

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-due',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(async () => { await env.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); });

async function createGroup() {
  const a = db('a');
  const batch = a.batch();
  batch.set(a.doc(`groups/${G}`), {
    name: 'Crew', ownerId: 'a', inviteCode: 'ABC234', members: ['a'], memberNames: { a: 'Ann' },
    status: 'forming', rules, signatures: {}, createdAt: now(),
  });
  batch.set(a.doc('inviteCodes/ABC234'), { groupId: G, createdBy: 'a' });
  await batch.commit();
}
const join = (uid: string) =>
  db(uid).doc(`groups/${G}`).update({ members: FV.arrayUnion(uid), [`memberNames.${uid}`]: uid.toUpperCase() });
const sign = (uid: string) => db(uid).doc(`groups/${G}`).update({ [`signatures.${uid}`]: true });

async function activeGroup() {
  await createGroup();
  for (const u of ['b', 'c', 'd']) await join(u);
  for (const u of ['a', 'b', 'c', 'd']) await sign(u);
  await db('a').doc(`groups/${G}`).update({
    status: 'active', startedAt: now(), verifierOf: { a: 'd', b: 'a', c: 'b', d: 'c' },
  });
}
const todoData = (owner: string, verifier: string) => ({
  ownerId: owner, verifierId: verifier, title: 'Gym', kind: 'daily', day: '2026-12-17',
  deadline: inHours(5), status: 'planned', round: 1, photoCount: 0, createdAt: now(),
});
const photo = (owner: string, round = 1, size = 2000) => ({
  data: 'data:image/jpeg;base64,' + 'A'.repeat(size), ownerId: owner, round, createdAt: now(),
});

describe('users', () => {
  it('can write only your own profile', async () => {
    await assertSucceeds(db('a').doc('users/a').set({ name: 'Ann', email: 'a@x.com', groupId: null, createdAt: now() }));
    await assertFails(db('a').doc('users/b').set({ name: 'Bob', createdAt: now() }));
    await assertFails(db('b').doc('users/a').get());
  });
});

describe('forming a group', () => {
  it('creates a group with an invite code', async () => {
    await assertSucceeds(createGroup());
    await assertSucceeds(db('z').doc('inviteCodes/ABC234').get());
    await assertFails(db('z').collection('inviteCodes').get());
  });

  it('outsiders cannot read the group; members can', async () => {
    await createGroup();
    await assertFails(db('z').doc(`groups/${G}`).get());
    await join('b');
    await assertSucceeds(db('b').doc(`groups/${G}`).get());
  });

  it('you can only add yourself, and max 40 people', async () => {
    await createGroup();
    await assertFails(db('b').doc(`groups/${G}`).update({ members: FV.arrayUnion('c') }));
    for (let i = 1; i < 40; i++) await join('u' + i);
    await assertFails(join('u40'));
  });

  it('only the owner edits rules, and editing wipes signatures', async () => {
    await createGroup(); await join('b'); await sign('b');
    await assertFails(db('b').doc(`groups/${G}`).update({ rules: { ...rules, penaltyAmount: 1 } }));
    await assertFails(db('a').doc(`groups/${G}`).update({ rules: { ...rules, penaltyAmount: 1 } })); // signatures kept
    await assertSucceeds(db('a').doc(`groups/${G}`).update({ rules: { ...rules, penaltyAmount: 1 }, signatures: {} }));
  });

  it('you can only sign for yourself', async () => {
    await createGroup(); await join('b');
    await assertFails(db('b').doc(`groups/${G}`).update({ 'signatures.a': true }));
    await assertSucceeds(sign('b'));
  });

  it('start needs everyone signed and a correct circle', async () => {
    await createGroup(); await join('b'); await join('c');
    await sign('a'); await sign('b');
    const start = (v: object) => db('a').doc(`groups/${G}`).update({ status: 'active', startedAt: now(), verifierOf: v });
    await assertFails(start({ a: 'c', b: 'a', c: 'b' })); // c has not signed
    await sign('c');
    await assertFails(start({ a: 'b', b: 'c', c: 'a' })); // wrong direction
    await assertFails(db('b').doc(`groups/${G}`).update({ status: 'active', startedAt: now(), verifierOf: { a: 'c', b: 'a', c: 'b' } }));
    await assertSucceeds(start({ a: 'c', b: 'a', c: 'b' }));
    // locked now
    await assertFails(db('a').doc(`groups/${G}`).update({ rules: { ...rules, penaltyAmount: 1 }, signatures: {} }));
    await assertFails(join('d'));
  });

  it('can start with 2 people who check each other, but not alone', async () => {
    await createGroup(); await sign('a');
    await assertFails(db('a').doc(`groups/${G}`).update({ status: 'active', startedAt: now(), verifierOf: { a: 'a' } }));
    await join('b'); await sign('a'); await sign('b');
    await assertSucceeds(db('a').doc(`groups/${G}`).update({ status: 'active', startedAt: now(), verifierOf: { a: 'b', b: 'a' } }));
  });

  it('a full circle of 40 can start, and a broken one cannot', async () => {
    await createGroup();
    const m = ['a', ...Array.from({ length: 39 }, (_, i) => 'u' + (i + 1))];
    for (const u of m.slice(1)) await join(u);
    for (const u of m) await sign(u);
    const circle = Object.fromEntries(m.map((u, i) => [u, m[(i - 1 + m.length) % m.length]]));
    const broken = { ...circle, u35: 'u5' };
    await assertFails(db('a').doc(`groups/${G}`).update({ status: 'active', startedAt: now(), verifierOf: broken }));
    await assertSucceeds(db('a').doc(`groups/${G}`).update({ status: 'active', startedAt: now(), verifierOf: circle }));
  });
});

describe('to-dos, photos and verification', () => {
  beforeEach(activeGroup);
  const todo = (uid: string) => db(uid).doc(`groups/${G}/todos/t1`);
  const photoRef = (uid: string, id = 'p1') => db(uid).doc(`groups/${G}/todos/t1/photos/${id}`);

  it('a to-do must name your real verifier', async () => {
    await assertFails(todo('b').set(todoData('b', 'c')));
    await assertFails(todo('b').set(todoData('a', 'd'))); // not your own
    await assertFails(todo('b').set({ ...todoData('b', 'a'), status: 'approved' }));
    await assertSucceeds(todo('b').set(todoData('b', 'a')));
    await assertFails(db('z').doc(`groups/${G}/todos/t1`).get());
  });

  it('daily deadline cannot be far away', async () => {
    await assertFails(todo('b').set({ ...todoData('b', 'a'), deadline: inHours(80) }));
    await assertSucceeds(todo('b').set({ ...todoData('b', 'a'), kind: 'long', deadline: inHours(80) }));
  });

  it('photos: owner only, size limit, then submit', async () => {
    await todo('b').set(todoData('b', 'a'));
    await assertFails(photoRef('a').set(photo('a')));
    await assertFails(photoRef('b').set(photo('b', 1, 700_001)));
    await assertFails(photoRef('b').set(photo('b', 2))); // round 2 not open
    await assertSucceeds(photoRef('b').set(photo('b')));
    await assertSucceeds(photoRef('b', 'p2').set(photo('b')));
    await assertSucceeds(photoRef('a', 'p2').get()); // group can see
    await assertFails(todo('b').update({ status: 'submitted', submittedAt: now(), photoCount: 0 }));
    await assertSucceeds(todo('b').update({ status: 'submitted', submittedAt: now(), photoCount: 2 }));
    await assertSucceeds(photoRef('b', 'p3').set(photo('b'))); // more photos after sending are fine
    await assertFails(photoRef('b', 'p4').set(photo('b', 2))); // but only in the sent round
    await assertSucceeds(todo('b').update({ photoCount: 3 }));
    await assertFails(todo('b').update({ photoCount: 1 })); // count only goes up
    await assertFails(photoRef('b').delete()); // and sent photos stay
  });

  it('details: written at creation, owner can change them any time, nothing else', async () => {
    await assertFails(todo('b').set({ ...todoData('b', 'a'), note: 'x'.repeat(1001) }));
    await assertSucceeds(todo('b').set({ ...todoData('b', 'a'), note: 'Chapter 3, pages 40-50' }));
    await photoRef('b').set(photo('b'));
    await todo('b').update({ status: 'submitted', submittedAt: now(), photoCount: 1 });
    await todo('a').update({ status: 'approved', decidedAt: now() });
    await assertSucceeds(todo('b').update({ note: 'Done in 40 minutes' })); // after it is approved too
    await assertFails(todo('b').update({ title: 'Something else' }));
    await assertFails(todo('b').update({ note: 'ok', title: 'Something else' }));
    await assertFails(todo('a').update({ note: 'not yours' }));
  });

  it('only the previous person can approve or reject', async () => {
    await todo('b').set(todoData('b', 'a'));
    await photoRef('b').set(photo('b'));
    await todo('b').update({ status: 'submitted', submittedAt: now(), photoCount: 1 });
    await assertFails(todo('c').update({ status: 'approved', decidedAt: now() }));
    await assertFails(todo('b').update({ status: 'approved', decidedAt: now() }));
    await assertSucceeds(todo('a').update({ status: 'rejected', decidedAt: now(), reason: 'Blurry' }));
  });

  it('one resubmit after a rejection, then a second rejection is final', async () => {
    await todo('b').set(todoData('b', 'a'));
    await photoRef('b').set(photo('b'));
    await todo('b').update({ status: 'submitted', submittedAt: now(), photoCount: 1 });
    await todo('a').update({ status: 'rejected', decidedAt: now(), reason: '' });

    await assertFails(photoRef('b', 'r1').set(photo('b', 1)));
    await assertSucceeds(photoRef('b', 'r1').set(photo('b', 2)));
    await assertSucceeds(todo('b').update({ status: 'submitted', submittedAt: now(), photoCount: 1, round: 2 }));
    await todo('a').update({ status: 'rejected', decidedAt: now() });
    await assertFails(photoRef('b', 'r2').set(photo('b', 2)));
    await assertFails(todo('b').update({ status: 'submitted', submittedAt: now(), photoCount: 1, round: 2 }));
  });

  it('delete is allowed only for a fresh, planned to-do', async () => {
    await todo('b').set(todoData('b', 'a'));
    await assertFails(todo('c').delete());
    await assertSucceeds(todo('b').delete());
  });

  it('ledger: the debtor cannot mark their own debt paid', async () => {
    await todo('b').set(todoData('b', 'a'));
    const s = (uid: string, debtor: string) =>
      db(uid).doc(`groups/${G}/settlements/t1`).set({ debtorId: debtor, confirmedBy: uid, at: now() });
    await assertFails(s('b', 'b'));
    await assertFails(s('c', 'a')); // wrong debtor
    await assertSucceeds(s('c', 'b'));
  });

  it('reports can be written but not read', async () => {
    const r = { groupId: G, todoId: 't1', photoId: 'p1', photoOwnerId: 'b', reporterId: 'a', reason: 'not ok', createdAt: now() };
    await assertSucceeds(db('a').collection('reports').add(r));
    await assertFails(db('z').collection('reports').add({ ...r, reporterId: 'z' }));
    await assertFails(db('a').collection('reports').get());
  });

  it('leaving closes the circle; then your old to-dos can be deleted', async () => {
    await todo('b').set(todoData('b', 'a'));
    await assertFails(db('b').doc(`groups/${G}`).update({
      members: ['a', 'c', 'd'], [`memberNames.b`]: FV.delete(), 'signatures.b': FV.delete(),
      verifierOf: { a: 'd', c: 'b', d: 'c' }, // wrong: c must now be checked by a
    }));
    await assertSucceeds(db('b').doc(`groups/${G}`).update({
      members: ['a', 'c', 'd'], [`memberNames.b`]: FV.delete(), 'signatures.b': FV.delete(),
      verifierOf: { a: 'd', c: 'a', d: 'c' },
    }));
    await assertFails(db('b').doc(`groups/${G}`).get());
    await assertSucceeds(todo('b').delete());
  });
});

describe('email confirmation', () => {
  it('lets an unconfirmed person save only their own profile', async () => {
    const u = unconfirmed('z');
    await assertSucceeds(u.doc('users/z').set({ name: 'Zed', email: 'z@x.com', groupId: null, createdAt: now(), termsVersion: '2026-12-17', termsAcceptedAt: now() }));
    await assertFails(u.doc('users/z').set({ name: 'Zed', isAdmin: true }));
    await assertFails(u.doc(`groups/${G}x`).set({
      name: 'Crew', ownerId: 'z', inviteCode: 'ZZZ234', members: ['z'], memberNames: { z: 'Zed' },
      status: 'forming', rules, signatures: {}, createdAt: now(),
    }));
  });
  it('keeps unconfirmed people out of groups and invite codes', async () => {
    await createGroup();
    const u = unconfirmed('z');
    await assertFails(u.doc('inviteCodes/ABC234').get());
    await assertFails(u.doc(`groups/${G}`).update({ members: FV.arrayUnion('z'), 'memberNames.z': 'Z' }));
    await assertSucceeds(join('b'));
  });
});

describe('usernames', () => {
  const profile = (u?: string) => ({ name: 'Jo', email: 'jo@x.com', groupId: null, createdAt: now(), ...(u ? { username: u } : {}) });
  async function claim(uid: string, u: string, who = db(uid)) {
    const b = who.batch();
    b.set(who.doc(`users/${uid}`), profile(u));
    b.set(who.doc(`usernames/${u}`), { uid });
    await b.commit();
  }

  it('claims a username together with the profile, even before the email is confirmed', async () => {
    await assertSucceeds(claim('a', 'jo_kim', unconfirmed('a')));
    await assertSucceeds(env.unauthenticatedContext().firestore().doc('usernames/jo_kim').get());
  });
  it('two people cannot have the same username', async () => {
    await claim('a', 'jo_kim');
    await assertFails(claim('b', 'jo_kim'));
    await assertFails(db('b').doc('usernames/jo_kim').set({ uid: 'b' }));
    await assertFails(db('b').doc('usernames/jo_kim').delete());
  });
  it('a profile cannot point at a username it does not own, or change it later', async () => {
    await claim('a', 'jo_kim');
    await assertFails(db('b').doc('users/b').set(profile('jo_kim')));
    await assertFails(db('a').doc('users/a').update({ username: 'other' }));
    await assertSucceeds(db('a').doc('users/a').update({ groupId: null }));
  });
  it('a username claim needs a matching profile, and a valid name', async () => {
    await assertFails(db('a').doc('usernames/jo_kim').set({ uid: 'a' }));
    await assertFails(claim('a', 'Jo Kim'));
    await assertFails(env.unauthenticatedContext().firestore().collection('usernames').get());
  });
  it('group handles must be your own username', async () => {
    await claim('a', 'ann');
    await claim('b', 'ben');
    const a = db('a');
    const batch = a.batch();
    batch.set(a.doc(`groups/${G}`), {
      name: 'Crew', ownerId: 'a', inviteCode: 'ABC234', members: ['a'], memberNames: { a: 'Ann' }, memberHandles: { a: 'ann' },
      status: 'forming', rules, signatures: {}, createdAt: now(),
    });
    batch.set(a.doc('inviteCodes/ABC234'), { groupId: G, createdBy: 'a' });
    await assertSucceeds(batch.commit());
    await assertFails(db('b').doc(`groups/${G}`).update({ members: FV.arrayUnion('b'), 'memberNames.b': 'Ben', 'memberHandles.b': 'ann' }));
    await assertSucceeds(db('b').doc(`groups/${G}`).update({ members: FV.arrayUnion('b'), 'memberNames.b': 'Ben', 'memberHandles.b': 'ben' }));
  });
});

describe('class mode', () => {
  const classRules = { penaltyAmount: 0, penaltyUnit: '', penaltyText: '', planByHour: 10 };
  const exam = { name: 'Midterm', day: '2026-12-31' };
  async function createClass() {
    const t = db('t');
    const batch = t.batch();
    batch.set(t.doc(`groups/${G}`), {
      name: '3-2', ownerId: 't', inviteCode: 'CLS234', members: ['t'], memberNames: { t: 'Teacher' },
      status: 'forming', rules: classRules, signatures: {}, mode: 'class', teacherId: 't', exam, createdAt: now(),
    });
    batch.set(t.doc('inviteCodes/CLS234'), { groupId: G, createdBy: 't' });
    await batch.commit();
  }
  async function activeClass() {
    await createClass();
    for (const u of ['a', 'b']) await join(u);
    for (const u of ['t', 'a', 'b']) await sign(u);
    await db('t').doc(`groups/${G}`).update({ status: 'active', startedAt: now(), verifierOf: { a: 'b', b: 'a' } });
  }

  it('only the creator can be the teacher', async () => {
    await assertFails(db('a').doc(`groups/${G}`).set({
      name: '3-2', ownerId: 'a', inviteCode: 'CLS234', members: ['a'], memberNames: { a: 'A' },
      status: 'forming', rules: classRules, signatures: {}, mode: 'class', teacherId: 't', createdAt: now(),
    }));
    await assertSucceeds(createClass());
  });

  it('starts with the teacher outside the circle', async () => {
    await createClass();
    for (const u of ['a', 'b']) await join(u);
    for (const u of ['t', 'a', 'b']) await sign(u);
    // a circle that includes the teacher is wrong
    await assertFails(db('t').doc(`groups/${G}`).update({ status: 'active', startedAt: now(), verifierOf: { t: 'b', a: 't', b: 'a' } }));
    await assertSucceeds(db('t').doc(`groups/${G}`).update({ status: 'active', startedAt: now(), verifierOf: { a: 'b', b: 'a' } }));
  });

  it('the teacher sets the next exam; students cannot', async () => {
    await activeClass();
    await assertSucceeds(db('t').doc(`groups/${G}`).update({ exam: { name: 'Final', day: '2027-02-10' } }));
    await assertFails(db('a').doc(`groups/${G}`).update({ exam: { name: 'None', day: '2027-09-10' } }));
    await assertFails(db('t').doc(`groups/${G}`).update({ exam: { name: 'Final', day: 'soon' } }));
  });

  it('students plan to-dos with a subject; the teacher reads them but cannot plan', async () => {
    await activeClass();
    await assertSucceeds(db('a').doc(`groups/${G}/todos/x`).set({ ...todoData('a', 'b'), subject: 'Math' }));
    await assertSucceeds(db('t').doc(`groups/${G}/todos/x`).get());
    await assertFails(db('t').doc(`groups/${G}/todos/y`).set(todoData('t', 'a')));
  });

  it('no money ledger in a class', async () => {
    await activeClass();
    await db('b').doc(`groups/${G}/todos/x`).set(todoData('b', 'a'));
    await assertFails(db('a').doc(`groups/${G}/settlements/x`).set({ debtorId: 'b', confirmedBy: 'a', at: now() }));
  });
});

describe('checking is a duty', () => {
  it('a checker who let proof auto-approve can be marked as owing', async () => {
    await activeGroup();
    // b's to-do, checked by a, sent 25 hours ago and never checked
    await env.withSecurityRulesDisabled(async (c) => {
      await c.firestore().doc(`groups/${G}/todos/late`).set({
        ...todoData('b', 'a'), status: 'submitted', photoCount: 1, submittedAt: TS.fromMillis(Date.now() - 25 * 3600_000),
      });
      await c.firestore().doc(`groups/${G}/todos/fresh`).set({
        ...todoData('b', 'a'), status: 'submitted', photoCount: 1, submittedAt: TS.fromMillis(Date.now() - 2 * 3600_000),
      });
    });
    await assertSucceeds(db('c').doc(`groups/${G}/settlements/late`).set({ debtorId: 'a', confirmedBy: 'c', at: now() }));
    // still inside the 24 hours: the checker owes nothing yet
    await assertFails(db('c').doc(`groups/${G}/settlements/fresh`).set({ debtorId: 'a', confirmedBy: 'c', at: now() }));
    // someone who is neither owner nor checker
    await assertFails(db('b').doc(`groups/${G}/settlements/late`).set({ debtorId: 'd', confirmedBy: 'b', at: now() }));
  });
});
