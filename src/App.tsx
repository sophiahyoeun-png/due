import { useState } from 'react';
import { User } from 'firebase/auth';
import { useAuthUser, useGroup, useNow, useSettled, useTodos, useUserDoc } from './hooks';
import { outcome } from './logic/rules';
import { AuthScreen } from './screens/AuthScreen';
import { GroupSetup } from './screens/GroupSetup';
import { Lobby } from './screens/Lobby';
import { VerifyEmail } from './screens/VerifyEmail';
import { Welcome } from './screens/Welcome';
import { CheckTab, HomeTab, LedgerTab, MeTab, MineTab, PointsTab } from './screens/Tabs';
import { TodoSheet } from './components/TodoSheet';
import { Icon } from './ui';
import { t, useLang } from './i18n';

export default function App() {
  useLang(); // re-draw everything when the language changes
  const user = useAuthUser();
  if (user === undefined) return <Splash />;
  if (user === null) return <AuthScreen />;
  return <Gate user={user} />;
}

/** Only confirmed emails get in. */
function Gate({ user }: { user: User }) {
  const [, bump] = useState(0);
  if (!user.emailVerified) return <VerifyEmail user={user} onVerified={() => bump((n) => n + 1)} />;
  return <SignedIn user={user} />;
}

function Splash() {
  return <div className="splash"><h1 className="wordmark big">solid-arity</h1></div>;
}

/** From this hour, remind people who still have proof to check. */
const REMIND_HOUR = 22;

type Tab = 'home' | 'mine' | 'check' | 'ledger' | 'points' | 'me';

function SignedIn({ user }: { user: User }) {
  const userDoc = useUserDoc(user.uid);
  const group = useGroup(userDoc?.groupId);
  const active = group?.status === 'active';
  const todos = useTodos(group?.id, active);
  const settled = useSettled(group?.id, active);
  const now = useNow();
  const [tab, setTab] = useState<Tab>('home');
  const [openId, setOpenId] = useState<string | null>(null);

  if (userDoc === undefined) return <Splash />;
  if (userDoc === null) return <Welcome user={user} />;
  if (!userDoc.termsVersion || !userDoc.username) return <Welcome user={user} existing={userDoc} />;
  if (group === undefined) return <Splash />;
  const myName = userDoc.name;
  if (!group) return <GroupSetup user={user} myName={myName} myHandle={userDoc.username} />;
  if (group.status === 'forming') return <Lobby g={group} me={user.uid} user={user} />;

  const me = user.uid;
  const openTodo = todos.find((t) => t.id === openId) ?? null;
  const props = { g: group, me, todos, now, open: (t: { id: string }) => setOpenId(t.id) };
  const toCheck = todos.filter((t) => t.verifierId === me && outcome(t, now) === 'waiting').length;

  const isClass = group.mode === 'class';
  const isTeacher = isClass && group.teacherId === me;
  const tabs: { id: Tab; icon: string; label: string; badge?: number }[] = isTeacher ? [
    { id: 'home', icon: 'home', label: t('Class') },
    { id: 'points', icon: 'ledger', label: t('Points') },
    { id: 'me', icon: 'user', label: t('Me') },
  ] : [
    { id: 'home', icon: 'home', label: isClass ? t('Class') : t('Group') },
    { id: 'mine', icon: 'list', label: t('My to-dos') },
    { id: 'check', icon: 'check', label: t('Check'), badge: toCheck },
    isClass ? { id: 'points', icon: 'ledger', label: t('Points') } : { id: 'ledger', icon: 'ledger', label: t('Ledger') },
    { id: 'me', icon: 'user', label: t('Me') },
  ];

  return (
    <div className="app">
      <header className="topbar">
        <span className="wordmark">solid-arity</span>
        <span className="muted small">{group.name}</span>
      </header>
      <nav className="tabbar">
        {tabs.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)} aria-label={t.label}>
            <Icon name={t.icon} />
            <span className="tab-label">{t.label}</span>
            {!!t.badge && <span className="badge">{t.badge}</span>}
          </button>
        ))}
      </nav>
      <main>
        {toCheck > 0 && new Date(now).getHours() >= REMIND_HOUR && tab !== 'check' && (
          <div className="remind" role="status">
            <span>{t("It's past 10 pm: {n} waiting for your check. If you don't check in time, it counts against you.", { n: toCheck })}</span>
            <button className="btn small" onClick={() => setTab('check')}>{t('Check now')}</button>
          </div>
        )}
        {tab === 'home' && <HomeTab {...props} />}
        {tab === 'mine' && <MineTab {...props} />}
        {tab === 'check' && <CheckTab {...props} />}
        {tab === 'points' && <PointsTab {...props} />}
        {tab === 'ledger' && <LedgerTab {...props} settled={settled} />}
        {tab === 'me' && <MeTab {...props} user={user} />}
      </main>
      {openTodo && <TodoSheet g={group} t={openTodo} me={me} now={now} onClose={() => setOpenId(null)} />}
    </div>
  );
}
