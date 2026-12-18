import { t } from './i18n';
// Everything that reads or writes Firestore lives here.
import {
  arrayUnion, collection, deleteDoc, deleteField, doc, DocumentData, getDoc, getDocs, increment, query,
  serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import {
  createUserWithEmailAndPassword, deleteUser, EmailAuthProvider, GoogleAuthProvider, reauthenticateWithCredential,
  reauthenticateWithPopup, signInWithPopup, signInWithRedirect,
  sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, updateProfile, User,
} from 'firebase/auth';
import { auth, db } from './firebase';
import { circleOf, Kind, makeInviteCode, Todo, verifierMap } from './logic/rules';
import { DnsAnswer, mailVerdict, normUsername, signupProblem, TERMS_VERSION, usernameProblem } from './logic/signup';

export interface GroupRules {
  penaltyAmount: number;
  penaltyUnit: string;
  penaltyText: string;
  planByHour: number;
}

export interface Group {
  id: string;
  name: string;
  ownerId: string;
  inviteCode: string;
  members: string[]; // also the circle order
  memberNames: Record<string, string>;
  memberHandles: Record<string, string>;
  status: 'forming' | 'active';
  rules: GroupRules;
  signatures: Record<string, boolean>;
  verifierOf?: Record<string, string>;
  startedAt?: number | null;
  /** 'class': made by a teacher for exam prep. The teacher watches; students check each other. */
  mode: 'friends' | 'class';
  teacherId?: string | null;
  exam?: Exam | null;
}

export interface Exam {
  name: string;
  day: string; // 'YYYY-MM-DD'
}

export interface Photo {
  id: string;
  data: string;
  ownerId: string;
  round: 1 | 2;
  createdAt: number;
}

export interface UserDoc {
  name: string;
  email: string;
  groupId: string | null;
  termsVersion?: string;
  username?: string;
}

export const DEFAULT_RULES: GroupRules = {
  penaltyAmount: 5000,
  penaltyUnit: '₩',
  penaltyText: 'Paid into a shared fund we spend together.',
  planByHour: 10,
};

const ms = (v: unknown): number | null => (v instanceof Timestamp ? v.toMillis() : null);

export function toTodo(id: string, d: DocumentData): Todo {
  return {
    id,
    ownerId: d.ownerId,
    verifierId: d.verifierId,
    title: d.title,
    kind: d.kind,
    day: d.day,
    deadline: ms(d.deadline) ?? 0,
    status: d.status,
    round: d.round ?? 1,
    photoCount: d.photoCount ?? 0,
    createdAt: ms(d.createdAt) ?? Date.now(),
    submittedAt: ms(d.submittedAt),
    decidedAt: ms(d.decidedAt),
    reason: d.reason ?? '',
    subject: d.subject ?? undefined,
    note: d.note ?? '',
  };
}

export function toGroup(id: string, d: DocumentData): Group {
  return {
    id,
    name: d.name,
    ownerId: d.ownerId,
    inviteCode: d.inviteCode,
    members: d.members ?? [],
    memberNames: d.memberNames ?? {},
    memberHandles: d.memberHandles ?? {},
    status: d.status,
    rules: d.rules,
    signatures: d.signatures ?? {},
    verifierOf: d.verifierOf,
    startedAt: ms(d.startedAt),
    mode: d.mode === 'class' ? 'class' : 'friends',
    teacherId: d.teacherId ?? null,
    exam: d.exam ?? null,
  };
}

export function toPhoto(id: string, d: DocumentData): Photo {
  return { id, data: d.data, ownerId: d.ownerId, round: d.round ?? 1, createdAt: ms(d.createdAt) ?? Date.now() };
}

// ---------- account ----------

export async function signUp(name: string, rawUsername: string, email: string, password: string, agreed: boolean) {
  const problem = signupProblem(name, rawUsername, email, password, agreed);
  if (problem) throw new Error(problem);
  const username = normUsername(rawUsername);
  if (!(await usernameFree(username))) throw new Error(TAKEN);
  if ((await canGetMail(email)) === 'no') {
    throw new Error(t('"{domain}" can\'t receive email. Check the part after @ for a typo.', { domain: email.trim().split('@')[1] }));
  }
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(cred.user, { displayName: name.trim() });
  try {
    await saveProfile(cred.user.uid, username, {
      name: name.trim(), email: email.trim().toLowerCase(), groupId: null, createdAt: serverTimestamp(),
      termsVersion: TERMS_VERSION, termsAcceptedAt: serverTimestamp(),
    });
  } catch (e) {
    await deleteUser(cred.user).catch(() => signOut(auth)); // someone took the username a second ago
    throw usernameFree(username).then((free) => (free ? e : new Error(TAKEN)), () => e);
  }
  await sendVerifyEmail(cred.user);
}

const TAKEN = 'That username is taken. Try another one.';

/** Is this username still free? Anyone may look up a username (it only maps to an account id). */
export async function usernameFree(raw: string): Promise<boolean> {
  const snap = await getDoc(doc(db, 'usernames', normUsername(raw)));
  return !snap.exists();
}

/** Profile and username claim go together, so a username can only belong to one person. */
async function saveProfile(uid: string, username: string, data: Record<string, unknown>, merge = false) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'users', uid), { ...data, username }, { merge });
  batch.set(doc(db, 'usernames', username), { uid });
  await batch.commit();
}

/** Asks public DNS whether the email's domain takes mail. If the lookup itself fails, we don't block (the email link still decides). */
export async function canGetMail(email: string): Promise<'yes' | 'no' | 'unknown'> {
  if (import.meta.env.VITE_USE_EMULATOR) return 'unknown'; // local testing: fake domains are fine
  const domain = email.trim().toLowerCase().split('@')[1];
  const ask = async (type: string): Promise<DnsAnswer> => {
    const q = `name=${encodeURIComponent(domain)}&type=${type}`;
    const one = (url: string) => fetch(url, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(4000) })
      .then((r) => { if (!r.ok) throw new Error('dns'); return r.json() as Promise<DnsAnswer>; });
    return one(`https://cloudflare-dns.com/dns-query?${q}`).catch(() => one(`https://dns.google/resolve?${q}`));
  };
  try {
    const mx = await ask('MX');
    const first = mailVerdict(mx);
    if (first !== 'unknown' || mx.Status !== 0) return first;
    return mailVerdict(mx, await ask('A'));
  } catch {
    return 'unknown';
  }
}

async function freeUsername(uid: string) {
  const me = await getDoc(doc(db, 'users', uid));
  const u = me.exists() ? (me.data().username as string | undefined) : undefined;
  if (u) await deleteDoc(doc(db, 'usernames', u)).catch(() => {});
}

/** Typed the wrong email? Remove the unconfirmed account so the email is free, then go back to sign-up. */
export async function startOver() {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await freeUsername(user.uid);
    await deleteDoc(doc(db, 'users', user.uid));
    await deleteUser(user);
  } catch {
    await signOut(auth);
  }
}

/** Email with a link that proves the address is real. Due stays locked until it is clicked. */
export async function sendVerifyEmail(user: User) {
  await sendEmailVerification(user, { url: `${window.location.origin}${import.meta.env.BASE_URL}` });
}

export async function logIn(email: string, password: string) {
  await signInWithEmailAndPassword(auth, email, password);
}

export async function resetPassword(email: string) {
  await sendPasswordResetEmail(auth, email);
}

/** Google sign-in. Google has already confirmed the email. Falls back to a full-page redirect if popups are blocked. */
export async function signInWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    if (code.includes('popup-blocked') || code.includes('operation-not-supported')) await signInWithRedirect(auth, provider);
    else throw e;
  }
}

export const usesPassword = (user: User) => user.providerData.some((p) => p.providerId === 'password');

/** First visit after Google sign-in (or an older account): save the profile together with the terms agreement. */
export async function acceptTerms(user: User, name: string, rawUsername: string, existing: UserDoc | null) {
  const clean = name.trim();
  if (!clean || clean.length > 40) throw new Error('Type your name (40 characters max).');
  const terms = { name: clean, termsVersion: TERMS_VERSION, termsAcceptedAt: serverTimestamp() };
  if (existing?.username) {
    await updateDoc(doc(db, 'users', user.uid), terms);
  } else {
    const problem = usernameProblem(rawUsername);
    if (problem) throw new Error(problem);
    const username = normUsername(rawUsername);
    if (!(await usernameFree(username))) throw new Error(TAKEN);
    const base = existing ? terms : { ...terms, email: (user.email ?? '').toLowerCase(), groupId: null, createdAt: serverTimestamp() };
    try {
      await saveProfile(user.uid, username, base, !!existing);
    } catch (e) {
      throw (await usernameFree(username).catch(() => true)) ? e : new Error(TAKEN);
    }
  }
  if (!user.displayName) await updateProfile(user, { displayName: clean }).catch(() => {});
}

// ---------- group ----------

/** Class mode: no money. Missed to-dos are only counted. */
export const CLASS_RULES: GroupRules = { penaltyAmount: 0, penaltyUnit: '', penaltyText: '', planByHour: 10 };

export async function createGroup(user: User, myName: string, groupName: string, myHandle?: string, klass?: { exam: Exam | null }) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = makeInviteCode();
    const gref = doc(collection(db, 'groups'));
    const batch = writeBatch(db);
    batch.set(gref, {
      name: groupName,
      ownerId: user.uid,
      inviteCode: code,
      members: [user.uid],
      memberNames: { [user.uid]: myName },
      ...(myHandle ? { memberHandles: { [user.uid]: myHandle } } : {}),
      status: 'forming',
      rules: klass ? CLASS_RULES : DEFAULT_RULES,
      signatures: {},
      ...(klass ? { mode: 'class', teacherId: user.uid, ...(klass.exam ? { exam: klass.exam } : {}) } : {}),
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'inviteCodes', code), { groupId: gref.id, createdBy: user.uid });
    try {
      await batch.commit();
      await updateDoc(doc(db, 'users', user.uid), { groupId: gref.id });
      return gref.id;
    } catch (e) {
      if (attempt === 4) throw e; // code taken by chance: try another
    }
  }
}

export async function joinGroup(user: User, myName: string, rawCode: string, myHandle?: string) {
  const code = rawCode.trim().toUpperCase();
  const snap = await getDoc(doc(db, 'inviteCodes', code));
  if (!snap.exists()) throw new Error('No group with that code.');
  const groupId = snap.data().groupId as string;
  try {
    await updateDoc(doc(db, 'groups', groupId), {
      members: arrayUnion(user.uid),
      [`memberNames.${user.uid}`]: myName,
      ...(myHandle ? { [`memberHandles.${user.uid}`]: myHandle } : {}),
    });
  } catch {
    throw new Error('Could not join. The group may be full (40 people) or already started.');
  }
  await updateDoc(doc(db, 'users', user.uid), { groupId });
}

export async function saveRules(groupId: string, name: string, rules: GroupRules, exam?: Exam | null) {
  // Changing the rules wipes every signature: everyone signs again.
  await updateDoc(doc(db, 'groups', groupId), { name, rules, signatures: {}, ...(exam !== undefined ? { exam: exam ?? deleteField() } : {}) });
}

/** Class: the teacher sets the next exam, which starts a new 14-day round. */
export async function setExam(groupId: string, exam: Exam) {
  await updateDoc(doc(db, 'groups', groupId), { exam });
}

export async function signRules(groupId: string, uid: string) {
  await updateDoc(doc(db, 'groups', groupId), { [`signatures.${uid}`]: true });
}

export async function startGroup(g: Group) {
  await updateDoc(doc(db, 'groups', g.id), {
    status: 'active',
    startedAt: serverTimestamp(),
    verifierOf: verifierMap(circleOf(g.members, g.teacherId)),
  });
}

// ---------- to-dos and photos ----------

const todosCol = (gid: string) => collection(db, 'groups', gid, 'todos');
const photosCol = (gid: string, tid: string) => collection(db, 'groups', gid, 'todos', tid, 'photos');

export async function addTodo(g: Group, uid: string, title: string, kind: Kind, day: string, deadline: number, subject?: string, note?: string) {
  await setDoc(doc(todosCol(g.id)), {
    ownerId: uid,
    verifierId: g.verifierOf![uid],
    title,
    kind,
    day,
    deadline: Timestamp.fromMillis(deadline),
    status: 'planned',
    round: 1,
    photoCount: 0,
    createdAt: serverTimestamp(),
    ...(subject ? { subject } : {}),
    ...(note ? { note: note.slice(0, 1000) } : {}),
  });
}

export async function deleteTodo(gid: string, tid: string) {
  const photos = await getDocs(photosCol(gid, tid));
  for (const p of photos.docs) await deleteDoc(p.ref);
  await deleteDoc(doc(todosCol(gid), tid));
}

export async function addPhoto(gid: string, tid: string, uid: string, data: string, round: 1 | 2) {
  await setDoc(doc(photosCol(gid, tid)), { data, ownerId: uid, round, createdAt: serverTimestamp() });
}

export async function removePhoto(gid: string, tid: string, pid: string) {
  await deleteDoc(doc(photosCol(gid, tid), pid));
}

/** After sending, the owner can still add more photos (never remove them). */
export async function countExtraPhotos(gid: string, tid: string, n: number) {
  await updateDoc(doc(db, 'groups', gid, 'todos', tid), { photoCount: increment(n) });
}

/** Details about the work. The owner can change this any time; nothing else. */
export async function saveNote(gid: string, tid: string, note: string) {
  await updateDoc(doc(db, 'groups', gid, 'todos', tid), { note: note.slice(0, 1000) });
}

export async function submitProof(gid: string, t: Todo, photoCount: number) {
  const ref = doc(todosCol(gid), t.id);
  if (t.status === 'rejected') {
    await updateDoc(ref, { status: 'submitted', submittedAt: serverTimestamp(), photoCount, round: 2 });
  } else {
    await updateDoc(ref, { status: 'submitted', submittedAt: serverTimestamp(), photoCount });
  }
}

export async function decide(gid: string, tid: string, approve: boolean, reason: string) {
  await updateDoc(doc(todosCol(gid), tid), {
    status: approve ? 'approved' : 'rejected',
    decidedAt: serverTimestamp(),
    reason: reason.trim().slice(0, 300),
  });
}

// ---------- ledger ----------

export async function markPaid(gid: string, todoId: string, debtorId: string, me: string) {
  await setDoc(doc(db, 'groups', gid, 'settlements', todoId), {
    debtorId, confirmedBy: me, at: serverTimestamp(),
  });
}

export async function unmarkPaid(gid: string, todoId: string) {
  await deleteDoc(doc(db, 'groups', gid, 'settlements', todoId));
}

// ---------- safety ----------

export async function reportPhoto(gid: string, tid: string, p: Photo, me: string, reason: string) {
  await setDoc(doc(collection(db, 'reports')), {
    groupId: gid, todoId: tid, photoId: p.id, photoOwnerId: p.ownerId,
    reporterId: me, reason: reason.slice(0, 500), createdAt: serverTimestamp(),
  });
}

/**
 * Leave the group. Your to-dos and photos are deleted; the circle closes up without you.
 * Used by "Leave group" (while forming) and by "Delete my account".
 */
export async function leaveGroup(uid: string, groupId: string) {
  const gsnap = await getDoc(doc(db, 'groups', groupId)).catch(() => null);
  if (gsnap?.exists()) {
    const g = toGroup(gsnap.id, gsnap.data());
    // Find my to-dos and photos while I can still read them.
    const mine: { tid: string; pids: string[] }[] = [];
    if (g.status === 'active') {
      const ts = await getDocs(query(todosCol(groupId), where('ownerId', '==', uid)));
      for (const t of ts.docs) {
        const ps = await getDocs(photosCol(groupId, t.id));
        mine.push({ tid: t.id, pids: ps.docs.map((p) => p.id) });
      }
    }
    const rest = g.members.filter((m) => m !== uid);
    if (rest.length === 0) {
      await deleteDoc(gsnap.ref);
      await deleteDoc(doc(db, 'inviteCodes', g.inviteCode)).catch(() => {});
    } else {
      const update: Record<string, unknown> = {
        members: rest,
        [`memberNames.${uid}`]: deleteField(),
        ...(g.memberHandles[uid] ? { [`memberHandles.${uid}`]: deleteField() } : {}),
        [`signatures.${uid}`]: deleteField(),
      };
      if (g.ownerId === uid) update.ownerId = rest[0];
      if (g.status === 'active') update.verifierOf = verifierMap(circleOf(rest, g.teacherId));
      await updateDoc(gsnap.ref, update);
    }
    for (const m of mine) {
      for (const pid of m.pids) await deleteDoc(doc(photosCol(groupId, m.tid), pid)).catch(() => {});
      await deleteDoc(doc(todosCol(groupId), m.tid)).catch(() => {});
    }
  }
  await updateDoc(doc(db, 'users', uid), { groupId: null }).catch(() => {});
}

/** Delete account: check password, leave the group, delete my profile, then the login itself. */
export async function deleteAccount(user: User, password: string, groupId: string | null) {
  if (usesPassword(user)) await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email!, password));
  else await reauthenticateWithPopup(user, new GoogleAuthProvider());
  if (groupId) await leaveGroup(user.uid, groupId);
  await freeUsername(user.uid);
  await deleteDoc(doc(db, 'users', user.uid));
  await deleteUser(user);
}
