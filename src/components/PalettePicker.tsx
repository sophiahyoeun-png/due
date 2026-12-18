import { useState } from 'react';
import { choosePalette, PALETTES, savedPalette } from '../theme';
import { t } from '../i18n';

/** Pick one colour set from the fixed group. Saved on this device. */
export function PalettePicker() {
  const [on, setOn] = useState(savedPalette());
  return (
    <section className="card">
      <h3>{t('Colours')}</h3>
      <div className="palettes" role="radiogroup" aria-label={t('Colours')}>
        {PALETTES.map((p) => (
          <button
            key={p.id}
            role="radio"
            aria-checked={on === p.id}
            className={`palette${on === p.id ? ' on' : ''}`}
            style={{ background: p.bg, color: p.text }}
            onClick={() => { choosePalette(p.id); setOn(p.id); }}
          >
            <span className="sw">{[p.bar, p.open, p.waiting, p.approved, p.resubmit, p.missed].map((c, k) => <i key={k} style={{ background: c }} />)}</span>
            {p.name}
          </button>
        ))}
      </div>
    </section>
  );
}
