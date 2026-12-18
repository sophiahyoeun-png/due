import { describe, expect, it } from 'vitest';
import keys from './keys.json';
import { LANGS } from './index';

const files = import.meta.glob<{ default: Record<string, string> }>('./*.json', { eager: true });
const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');

describe('translations', () => {
  it('has at least 10 languages', () => expect(LANGS.length).toBeGreaterThanOrEqual(10));
  for (const { code } of LANGS.filter((l) => l.code !== 'en')) {
    it(`${code} covers every text with the same placeholders`, () => {
      const dict = files[`./${code}.json`].default;
      for (const k of keys as string[]) {
        expect(dict[k], `${code}: ${k}`).toBeTruthy();
        expect(ph(dict[k]), `${code}: ${k}`).toBe(ph(k));
      }
    });
  }
});
