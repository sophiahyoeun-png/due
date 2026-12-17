import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// FIREBASE_CONFIG: the whole "firebaseConfig = { ... }" block copied from the Firebase console,
// saved as one GitHub repository variable. Each value in it is picked out here.
const KEYS: Record<string, string> = {
  apiKey: 'VITE_FIREBASE_API_KEY',
  authDomain: 'VITE_FIREBASE_AUTH_DOMAIN',
  projectId: 'VITE_FIREBASE_PROJECT_ID',
  storageBucket: 'VITE_FIREBASE_STORAGE_BUCKET',
  messagingSenderId: 'VITE_FIREBASE_MESSAGING_SENDER_ID',
  appId: 'VITE_FIREBASE_APP_ID',
};

function fromBlock(text = '') {
  const define: Record<string, string> = {};
  for (const [k, env] of Object.entries(KEYS)) {
    const m = text.match(new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"']+)["']`));
    if (m) define[`import.meta.env.${env}`] = JSON.stringify(m[1].trim());
  }
  return define;
}

// BASE_PATH is set by the GitHub Pages build (for example "/due/"). Locally it is "/".
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  define: fromBlock(process.env.FIREBASE_CONFIG),
  build: { chunkSizeWarningLimit: 1000 },
});
