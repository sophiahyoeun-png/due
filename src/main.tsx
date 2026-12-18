import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { captureInvite } from './invite';
import { applyPalette, savedPalette } from './theme';

applyPalette(savedPalette());

captureInvite();

const root = createRoot(document.getElementById('root')!);
const env = import.meta.env;

/**
 * Firebase settings come from .env when running on a laptop.
 * Online (Firebase Hosting) they are read from /__/firebase/init.json, which Firebase serves itself,
 * so no .env file is needed for the website.
 */
async function findConfig(): Promise<boolean> {
  if (env.VITE_USE_EMULATOR === '1' || env.VITE_FIREBASE_API_KEY) return true;
  try {
    const res = await fetch('/__/firebase/init.json');
    if (!res.ok) return false;
    const cfg = await res.json();
    if (!cfg?.apiKey) return false;
    (window as unknown as { __DUE_CONFIG__: unknown }).__DUE_CONFIG__ = cfg;
    return true;
  } catch {
    return false;
  }
}

findConfig().then((ok) => {
  if (!ok) {
    root.render(
      <div className="page narrow">
        <h1 className="wordmark">solid-arity</h1>
        <div className="card">
          <h3>Almost there</h3>
          <p>The Firebase settings are missing. On GitHub, add them under Settings → Secrets and variables → Actions → Variables
            (see the README). On a laptop, make a <code>.env</code> file (copy <code>.env.example</code>) and restart <code>npm run dev</code>.</p>
        </div>
      </div>,
    );
    return;
  }
  import('./App').then(({ default: App }) => {
    root.render(<StrictMode><App /></StrictMode>);
  });
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}
