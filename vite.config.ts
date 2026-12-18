import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { readFileSync } from 'node:fs';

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

const LANG_CODES = ['en', 'ko', 'ja', 'zh', 'es', 'fr', 'de', 'pt', 'vi', 'id', 'th'];
const read = (f: string) => JSON.parse(readFileSync(new URL(`./src/i18n/${f}`, import.meta.url), 'utf8'));
const SEO = read('seo.json') as Record<string, { description: string; uses: string[]; open: string; usesTitle: string }>;
const pageUrl = (code: string) => (code === 'en' ? SITE : `${SITE}${code}/`);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const HREFLANG = [
  ...LANG_CODES.map((c) => `<link rel="alternate" hreflang="${c === 'zh' ? 'zh-Hans' : c}" href="${pageUrl(c)}" />`),
  `<link rel="alternate" hreflang="x-default" href="${SITE}" />`,
].join('\n    ');

/** A plain page, one per language, that search engines can read: what solid-arity is, in that language. */
function langPage(code: string) {
  const dict = code === 'en' ? {} : read(`${code}.json`);
  const t = (k: string) => dict[k] || k;
  const seo = SEO[code];
  const title = `solid-arity · ${t('Plan it. Prove it. Your friends check.')}`;
  const steps = [
    ['Send photo proof.', 'Send photos for each to-do by midnight. Long-term to-dos: by their due date.'],
    ['One resubmit.', 'If your photos are rejected, you can resubmit once within 6 hours. A second rejection counts as a miss.'],
    ['Auto-approve.', "If your checker doesn't respond within 24 hours, your to-do is approved."],
    ['Penalty.', 'Make a group with 2 or more friends and agree on a penalty for each miss.'],
  ];
  return `<!doctype html>
<html lang="${code}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(seo.description)}" />
    <link rel="canonical" href="${pageUrl(code)}" />
    ${HREFLANG}
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="solid-arity" />
    <meta property="og:url" content="${pageUrl(code)}" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(seo.description)}" />
    <meta property="og:image" content="${SITE}og.png" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="icon" href="${BASE}favicon.png?v=4" type="image/png" />
    <meta name="theme-color" content="#e9e7e2" />
    <script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org', '@type': 'WebApplication', name: 'solid-arity', url: pageUrl(code), inLanguage: code,
      description: seo.description, applicationCategory: 'ProductivityApplication', operatingSystem: 'Any (web browser)',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    })}</script>
    <style>
      body{margin:0;background:#e9e7e2;color:#111;font:500 17px/1.45 "Helvetica Neue",Helvetica,Arial,"Apple SD Gothic Neo","Hiragino Sans","PingFang SC",sans-serif;word-break:${code === 'ko' ? 'keep-all' : 'normal'}}
      main{max-width:640px;margin:0 auto;padding:40px 20px 60px}
      h1{font-size:64px;line-height:.95;letter-spacing:-3px;margin:0 0 14px}
      .lead{font-size:24px;font-weight:600;margin:0 0 26px}
      h2{font-size:22px;margin:34px 0 8px}
      ol,ul{margin:0;padding:0;list-style:none}
      li{padding:12px 0;border-top:1px solid #d9d6cf}
      li b{display:block}
      .uses{display:flex;flex-wrap:wrap;gap:8px}.uses li{border:0;padding:8px 14px;border-radius:999px;background:#d8bf9f}
      .uses li:nth-child(3n+2){background:#a3b7aa}.uses li:nth-child(3n){background:#e9df7a}
      .go{display:inline-block;margin:30px 0 8px;background:#111;color:#fff;border-radius:999px;padding:15px 26px;font-weight:700;text-decoration:none}
      nav{margin-top:40px;font-size:14px;line-height:2}nav a{color:#111;margin-right:12px}
    </style>
  </head>
  <body>
    <main>
      <h1>solid-arity</h1>
      <p class="lead">${esc(t('Plan it. Prove it. Your friends check.'))}</p>
      <p>${esc(seo.description)}</p>
      <a class="go" href="${BASE}?lang=${code}">${esc(seo.open)} →</a>
      <h2>${esc(seo.usesTitle)}</h2>
      <ul class="uses">${seo.uses.map((u) => `<li>${esc(u)}</li>`).join('')}</ul>
      <h2>${esc(t('How solid-arity works'))}</h2>
      <ol>
        <li>${esc(t('Make a group with 2 or more friends and agree on a penalty for each miss.'))}</li>
        <li>${esc(t('Each day, plan your to-dos. Prove each one with photos.'))}</li>
        <li>${esc(t('A friend checks your proof. Missed or rejected proof means you owe the penalty.'))}</li>
      </ol>
      <h2>${esc(t('Rules'))}</h2>
      <ol>${steps.map(([a, b]) => `<li><b>${esc(t(a))}</b>${esc(t(b))}</li>`).join('')}</ol>
      <p>${esc(t('Your photos are seen only by your group. Never sold, never used for ads or AI.'))}</p>
      <nav>${LANG_CODES.map((c) => `<a href="${pageUrl(c) === SITE ? `${SITE}en/` : pageUrl(c)}" hreflang="${c}">${c.toUpperCase()}</a>`).join('')}</nav>
    </main>
  </body>
</html>
`;
}

/** Puts the real address into index.html and writes the language pages, sitemap.xml and robots.txt. */
function siteAddress(): Plugin {
  return {
    name: 'site-address',
    transformIndexHtml: (html) => html.replaceAll('%HREFLANG%', HREFLANG).replaceAll('%SITE%', SITE),
    generateBundle() {
      const pages = [...LANG_CODES.filter((c) => c !== 'en'), 'en'];
      for (const c of pages) this.emitFile({ type: 'asset', fileName: `${c}/index.html`, source: langPage(c) });
      const alts = LANG_CODES.map((c) => `<xhtml:link rel="alternate" hreflang="${c === 'zh' ? 'zh-Hans' : c}" href="${pageUrl(c)}"/>`).join('');
      const urls = LANG_CODES.map((c) => `  <url><loc>${pageUrl(c)}</loc>${alts}<changefreq>weekly</changefreq></url>`).join('\n');
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source:
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n` });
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
