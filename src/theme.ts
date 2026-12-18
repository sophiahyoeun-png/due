/**
 * Colour sets. A fixed group; each person picks one (saved on this device).
 * Card colours by to-do state: open, waiting, approved, resubmit, missed.
 */
export interface Palette {
  id: string;
  name: string;
  dark?: boolean;
  bg: string; text: string; muted: string; line: string; field: string; bar: string;
  open: string; waiting: string; approved: string; resubmit: string; missed: string;
}

export const PALETTES: Palette[] = [
  { id: 'paper', name: 'Paper', bg: '#e9e7e2', text: '#111111', muted: '#77746d', line: '#d9d6cf', field: '#ffffff', bar: '#111111',
    open: '#d8bf9f', waiting: '#d4d3cf', approved: '#a3b7aa', resubmit: '#e9df7a', missed: '#c98a7c' },
  { id: 'garden', name: 'Garden', bg: '#e8dfc5', text: '#3a2e1d', muted: '#7d6f5a', line: '#d3c8aa', field: '#f5efdd', bar: '#4f3d27',
    open: '#ac8c6e', waiting: '#bbbaab', approved: '#a0a994', resubmit: '#9e7c79', missed: '#4f3d27' },
  { id: 'velvet', name: 'Velvet', bg: '#ebdecc', text: '#1f2a22', muted: '#6f6a5e', line: '#d8c8b2', field: '#f6efe4', bar: '#283c2e',
    open: '#8b5a2e', waiting: '#d5c5ad', approved: '#283c2e', resubmit: '#c99a5b', missed: '#8d2a13' },
  { id: 'burgundy', name: 'Burgundy', bg: '#f3e8da', text: '#3b2419', muted: '#82705f', line: '#e2d4c2', field: '#fbf5ec', bar: '#6b1f27',
    open: '#6b4a32', waiting: '#e0d3c3', approved: '#556149', resubmit: '#b08a4d', missed: '#6b1f27' },
  { id: 'twilight', name: 'Twilight', bg: '#f1e9dc', text: '#1d2438', muted: '#787268', line: '#e0d6c6', field: '#fbf6ee', bar: '#293454',
    open: '#b97453', waiting: '#d4cbbd', approved: '#293454', resubmit: '#e0b48a', missed: '#662507' },
  { id: 'buttermilk', name: 'Buttermilk', bg: '#fbf6e6', text: '#43302e', muted: '#8a7a6e', line: '#ece3cc', field: '#ffffff', bar: '#43302e',
    open: '#fff1b5', waiting: '#e4dccd', approved: '#c1dbe8', resubmit: '#f2c98a', missed: '#43302e' },
  { id: 'rodeo', name: 'Rodeo', bg: '#ebe5dc', text: '#433a29', muted: '#857b6b', line: '#d9d0c2', field: '#f7f3ec', bar: '#433a29',
    open: '#c9af95', waiting: '#aba29c', approved: '#abac97', resubmit: '#957c60', missed: '#433a29' },
  { id: 'mono', name: 'Black & White', bg: '#ffffff', text: '#111111', muted: '#6b6b6b', line: '#e3e3e3', field: '#f4f4f4', bar: '#111111',
    open: '#ececec', waiting: '#cfcfcf', approved: '#111111', resubmit: '#9a9a9a', missed: '#555555' },
  { id: 'reverse', name: 'White & Black', dark: true, bg: '#0b0b0b', text: '#f5f5f5', muted: '#9a9a9a', line: '#262626', field: '#1a1a1a', bar: '#f5f5f5',
    open: '#2b2b2b', waiting: '#4a4a4a', approved: '#f5f5f5', resubmit: '#8a8a8a', missed: '#6e6e6e' },
  { id: 'midnight', name: 'Midnight', dark: true, bg: '#111b2f', text: '#f1e9d8', muted: '#8e887f', line: '#26324d', field: '#1b2740', bar: '#cdb58e',
    open: '#cdb58e', waiting: '#8e887f', approved: '#6f7a5c', resubmit: '#d9a66b', missed: '#603a2a' },
];

const KEY = 'due-palette';

/** Dark text on light colours, light text on dark ones. */
export function inkFor(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return L > 0.22 ? '#111111' : '#f7f1e6';
}

export function savedPalette(): string {
  try { return localStorage.getItem(KEY) || 'paper'; } catch { return 'paper'; }
}

export function applyPalette(id: string) {
  const p = PALETTES.find((x) => x.id === id) ?? PALETTES[0];
  const root = document.documentElement;
  const props = ['--cv-focus', '--cv-focus-ink', 'color-scheme', '--bg', '--text', '--muted', '--line', '--soft', '--field', '--blk', '--onblk', '--bar', '--bar-ink',
    ...['sand', 'gray', 'sage', 'yellow', 'terra'].flatMap((k) => [`--${k}`, `--${k}-ink`])];
  props.forEach((k) => root.style.removeProperty(k));
  root.dataset.palette = p.id;
  // Paper keeps following the device's light / dark setting
  if (p.id !== 'paper') {
    const set = (k: string, v: string) => root.style.setProperty(k, v);
    set('color-scheme', p.dark ? 'dark' : 'light');
    set('--bg', p.bg); set('--text', p.text); set('--muted', p.muted); set('--line', p.line); set('--soft', p.line);
    set('--field', p.field); set('--blk', p.bar); set('--onblk', inkFor(p.bar)); set('--bar', p.bar); set('--bar-ink', inkFor(p.bar));
    // On dark sets the picked circle is light, so it still stands out.
    if (p.dark) { set('--cv-focus', p.text); set('--cv-focus-ink', p.bg); }
    const cards: [string, string][] = [['sand', p.open], ['gray', p.waiting], ['sage', p.approved], ['yellow', p.resubmit], ['terra', p.missed]];
    for (const [k, v] of cards) { set(`--${k}`, v); set(`--${k}-ink`, inkFor(v)); }
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', p.id === 'paper' ? '#e9e7e2' : p.bg);
}

export function choosePalette(id: string) {
  try { localStorage.setItem(KEY, id); } catch { /* private mode: just this visit */ }
  applyPalette(id);
}
