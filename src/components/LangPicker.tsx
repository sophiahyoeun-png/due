import { getLang, LANGS, setLang, t, useLang } from '../i18n';

/** Language menu. */
export function LangPicker({ className = '' }: { className?: string }) {
  useLang();
  return (
    <label className={`lang ${className}`}>
      <span className="lang-icon" aria-hidden="true">🌐</span>
      <select aria-label={t('Language')} value={getLang()} onChange={(e) => setLang(e.target.value)}>
        {LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
      </select>
    </label>
  );
}
