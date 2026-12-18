import { Fragment, createElement, ReactNode, useSyncExternalStore } from 'react';
import ko from './ko.json';
import ja from './ja.json';
import zh from './zh.json';
import es from './es.json';
import fr from './fr.json';
import de from './de.json';
import pt from './pt.json';
import vi from './vi.json';
import id from './id.json';
import th from './th.json';

/** Languages people can pick. English text is the key; other languages map English → their words. */
export const LANGS = [
  { code: 'en', name: 'English' },
  { code: 'ko', name: '한국어' },
  { code: 'ja', name: '日本語' },
  { code: 'zh', name: '中文' },
  { code: 'es', name: 'Español' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' },
  { code: 'pt', name: 'Português' },
  { code: 'vi', name: 'Tiếng Việt' },
  { code: 'id', name: 'Bahasa Indonesia' },
  { code: 'th', name: 'ไทย' },
] as const;

const DICTS: Record<string, Record<string, string>> = { ko, ja, zh, es, fr, de, pt, vi, id, th };
const KEY = 'due-lang';

function detect(): string {
  try {
    // ?lang=ko from a language page: use it and remember it
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('lang') : null;
    if (q && LANGS.some((l) => l.code === q)) { localStorage.setItem(KEY, q); return q; }
    const saved = localStorage.getItem(KEY);
    if (saved && LANGS.some((l) => l.code === saved)) return saved;
  } catch { /* ignore */ }
  const nav = (typeof navigator !== 'undefined' ? navigator.language : 'en').toLowerCase().slice(0, 2);
  return LANGS.some((l) => l.code === nav) ? nav : 'en';
}

/** A clean, slightly bold font for each writing system; only the one in use is downloaded. */
const FONTS: Record<string, string> = {
  ko: 'Noto+Sans+KR:wght@400;500;600;700;800',
  ja: 'Noto+Sans+JP:wght@400;500;600;700;800',
  zh: 'Noto+Sans+SC:wght@400;500;600;700;800',
  th: 'Noto+Sans+Thai:wght@400;500;600;700;800',
};
function loadFont(code: string) {
  if (typeof document === 'undefined' || !FONTS[code]) return;
  const id = `font-${code}`;
  if (document.getElementById(id)) return;
  const l = document.createElement('link');
  l.id = id; l.rel = 'stylesheet';
  l.href = `https://fonts.googleapis.com/css2?family=${FONTS[code]}&display=swap`;
  document.head.appendChild(l);
}

let lang = detect();
const listeners = new Set<() => void>();
if (typeof document !== 'undefined') { document.documentElement.lang = lang; loadFont(lang); }

export const getLang = () => lang;

/** For dates and numbers: the language picked in the app. */
export const locale = () => (lang === 'zh' ? 'zh-CN' : lang);

export function setLang(code: string) {
  lang = code;
  try { localStorage.setItem(KEY, code); } catch { /* ignore */ }
  document.documentElement.lang = code;
  loadFont(code);
  listeners.forEach((f) => f());
}

/** Re-render when the language changes. */
export function useLang() {
  return useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, getLang, getLang);
}

function fill(s: string, vars?: Record<string, string | number>) {
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
}

/** Translate. Unknown text stays in English. */
export function t(en: string, vars?: Record<string, string | number>): string {
  return fill(DICTS[lang]?.[en] || en, vars);
}

/** Translate, with parts like <b>…</b> or buttons put in place of {name}. */
export function tn(en: string, vars: Record<string, ReactNode>): ReactNode {
  const s = DICTS[lang]?.[en] || en;
  const parts = s.split(/\{(\w+)\}/g);
  return createElement(Fragment, null, ...parts.map((p, i) => (i % 2 ? createElement(Fragment, { key: i }, vars[p] ?? `{${p}}`) : p)));
}
