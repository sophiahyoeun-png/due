import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import {
  connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
} from 'firebase/firestore';

const env = import.meta.env;
const useEmulator = env.VITE_USE_EMULATOR === '1';



// main.tsx finds the config (from .env, or from Firebase Hosting) before this file loads.
const hosted = (window as unknown as { __DUE_CONFIG__?: Record<string, string> }).__DUE_CONFIG__;

const app = initializeApp(
  useEmulator
    ? { apiKey: 'demo-key', projectId: 'demo-due', authDomain: 'localhost' }
    : env.VITE_FIREBASE_API_KEY
      ? {
          apiKey: env.VITE_FIREBASE_API_KEY,
          authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
          projectId: env.VITE_FIREBASE_PROJECT_ID,
          storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
          messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
          appId: env.VITE_FIREBASE_APP_ID,
        }
      : hosted!,
);

export const auth = getAuth(app);
auth.useDeviceLanguage(); // emails (confirm, reset) come in the phone's language, e.g. Korean
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (useEmulator) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
