import { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { auth, db } from './firebase';
import { Group, Photo, toGroup, toPhoto, toTodo, UserDoc } from './data';
import { Todo } from './logic/rules';

const opts = { serverTimestamps: 'estimate' as const };

export function useAuthUser() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  return user; // undefined = still loading
}

export function useUserDoc(uid: string | undefined) {
  const [u, setU] = useState<UserDoc | null | undefined>(undefined);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(doc(db, 'users', uid), (s) => setU(s.exists() ? (s.data() as UserDoc) : null), () => setU(null));
  }, [uid]);
  return u;
}

export function useGroup(gid: string | null | undefined) {
  const [g, setG] = useState<Group | null | undefined>(undefined);
  useEffect(() => {
    if (!gid) { setG(null); return; }
    return onSnapshot(doc(db, 'groups', gid), (s) => setG(s.exists() ? toGroup(s.id, s.data(opts)) : null), () => setG(null));
  }, [gid]);
  return g;
}

export function useTodos(gid: string | null | undefined, active: boolean) {
  const [list, setList] = useState<Todo[]>([]);
  useEffect(() => {
    if (!gid || !active) { setList([]); return; }
    return onSnapshot(
      collection(db, 'groups', gid, 'todos'),
      (s) => setList(s.docs.map((d) => toTodo(d.id, d.data(opts)))),
      (e) => console.error(e),
    );
  }, [gid, active]);
  return list;
}

export function useSettled(gid: string | null | undefined, active: boolean) {
  const [ids, setIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!gid || !active) return;
    return onSnapshot(collection(db, 'groups', gid, 'settlements'), (s) => setIds(new Set(s.docs.map((d) => d.id))));
  }, [gid, active]);
  return ids;
}

export function usePhotos(gid: string, tid: string | null) {
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  useEffect(() => {
    if (!tid) { setPhotos(null); return; }
    setPhotos(null);
    return onSnapshot(
      query(collection(db, 'groups', gid, 'todos', tid, 'photos'), orderBy('createdAt')),
      (s) => setPhotos(s.docs.map((d) => toPhoto(d.id, d.data(opts)))),
      () => setPhotos([]),
    );
  }, [gid, tid]);
  return photos;
}

/** Current time, refreshed every 30 seconds so countdowns and auto-approve update. */
export function useNow(everyMs = 30_000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

/** Photos this person reported are hidden for them on this device. */
export function useHiddenPhotos() {
  const key = 'due.hiddenPhotos';
  const [hidden, setHidden] = useState<Set<string>>(() => new Set(JSON.parse(localStorage.getItem(key) || '[]')));
  const hide = (id: string) => {
    const next = new Set(hidden).add(id);
    localStorage.setItem(key, JSON.stringify([...next]));
    setHidden(next);
  };
  return { hidden, hide };
}
