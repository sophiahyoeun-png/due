// Everything that reads or writes Firestore lives here.
import {
  arrayUnion, collection, deleteDoc, deleteField, doc, DocumentData, getDoc, getDocs, query,
  serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import {
  createUserWithEmailAndPassword, deleteUser, EmailAuthProvider, GoogleAuthProvider, reauthenticateWithCredential,
  reauthenticateWithPopup, signInWithPopup, signInWithRedirect,
  sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, updateProfile, User,
} from 'firebase/auth';
import { auth, db } from './firebase';
import { Kind, makeInviteCode, Todo, verifierMap } from './logic/rules';
import { DnsAnswer, mailVerdict, signupProblem, TERMS_VERSION } from './logic/signup';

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
  status: 'forming' | 'active';
  rules: GroupRules;
  signatures: Record<string, boolean>;
  verifierOf?: Record<string, string>;
  startedAt?: number | null;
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
    status: d.status,
    rules: d.rules,
    signatures: d.signatures ?? {},
    verifierOf: d.verifierOf,
    startedAt: ms(d.startedAt),
  };
}

export function toPhoto(id: string, d: DocumentData): Photo {
  return { id, data: d.data, ownerId: d.ownerId, round: d.round ?? 1, createdAt: ms(d.createdAt) ?? Date.now() };
}

// ---------- account ----------

export async function signUp(name: string, email: string, password: string, agreed: boolean) {
  const problem = signupProblem(name, email, password, agreed);
  if (problem) throw new Error(problem);
  if ((await canGetMail(email)) === 'no') {
    throw new Error(`"${email.trim().split('@')[1]}" can't receive email. Check the part after @ for a typo.`);
  }
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(cred.user, { displayName: name.trim() });
  await setDoc(doc(db, 'users', cred.user.uid), {
    name: name.trim(), email: email.trim().toLowerCase(), groupId: null, createdAt: serverTimestamp(),
    termsVersion: TERMS_VERSION, termsAcceptedAt: serverTimestamp(),
  });
  await sendVerifyEmail(cred.user);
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

/** Typed the wrong email? Remove the unconfirmed account so the email is free, then go back to sign-up. */
export async function startOver() {
  const user = auth.currentUser;
  if (!user) return;
  try {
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
export async function acceptTerms(user: User, name: string, existing: boolean) {
  const ref = doc(db, 'users', user.uid);
  const clean = name.trim();
  if (!clean || clean.length > 40) throw new Error('Type your name (40 characters max).');
  if (existing) {
    await updateDoc(ref, { name: clean, termsVersion: TERMS_VERSION, termsAcceptedAt: serverTimestamp() });
  } else {
    await setDoc(ref, {
      name: clean, email: (user.email ?? '').toLowerCase(), groupId: null, createdAt: serverTimestamp(),
      termsVersion: TERMS_VERSION, termsAcceptedAt: serverTimestamp(),
    });
  }
  if (!user.displayName) await updateProfile(user, { displayName: clean }).catch(() => {});
}

// ---------- group ----------

export async function createGroup(user: User, myName: string, groupName: string) {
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
      status: 'forming',
      rules: DEFAULT_RULES,
      signatures: {},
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

export async function joinGroup(user: User, myName: string, rawCode: string) {
  const code = rawCode.trim().toUpperCase();
  const snap = await getDoc(doc(db, 'inviteCodes', code));
  if (!snap.exists()) throw new Error('No group with that code.');
  const groupId = snap.data().groupId as string;
  try {
    await updateDoc(doc(db, 'groups', groupId), {
      members: arrayUnion(user.uid),
      [`memberNames.${user.uid}`]: myName,
    });
  } catch {
    throw new Error('Could not join. The group may be full (30 people) or already started.');
  }
  await updateDoc(doc(db, 'users', user.uid), { groupId });
}

export async function saveRules(groupId: string, name: string, rules: GroupRules) {
  // Changing the rules wipes every signature: everyone signs again.
  await updateDoc(doc(db, 'groups', groupId), { name, rules, signatures: {} });
}

export async function signRules(groupId: string, uid: string) {
  await updateDoc(doc(db, 'groups', groupId), { [`signatures.${uid}`]: true });
}

export async function startGroup(g: Group) {
  await updateDoc(doc(db, 'groups', g.id), {
    status: 'active',
    startedAt: serverTimestamp(),
    verifierOf: verifierMap(g.members),
  });
}

// ---------- to-dos and photos ----------

const todosCol = (gid: string) => collection(db, 'groups', gid, 'todos');
const photosCol = (gid: string, tid: string) => collection(db, 'groups', gid, 'todos', tid, 'photos');

export async function addTodo(g: Group, uid: string, title: string, kind: Kind, day: string, deadline: number) {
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
        [`signatures.${uid}`]: deleteField(),
      };
      if (g.ownerId === uid) update.ownerId = rest[0];
      if (g.status === 'active') update.verifierOf = verifierMap(rest);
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
  await deleteDoc(doc(db, 'users', user.uid));
  await deleteUser(user);
}
