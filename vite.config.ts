import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';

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

// BASE_PATH is set by the GitHub Pages build (for example "/solid-arity/"). Locally it is "/".
const BASE = process.env.BASE_PATH || '/';
// The site's full address, for search engines and link previews. Follows the repository name.
const SITE = (process.env.SITE_ORIGIN || 'http://localhost:5173') + BASE;

/** Puts the real address into index.html and writes sitemap.xml + robots.txt for it. */
function siteAddress(): Plugin {
  return {
    name: 'site-address',
    transformIndexHtml: (html) => html.replaceAll('%SITE%', SITE),
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source:
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${SITE}</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>\n</urlset>\n` });
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n` });
    },
  };
}

export default defineConfig({
  base: BASE,
  plugins: [react(), siteAddress()],
  define: fromBlock(process.env.FIREBASE_CONFIG),
  build: { chunkSizeWarningLimit: 1000 },
});
