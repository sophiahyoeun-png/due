import { ReactElement, useId } from 'react';
import { Group } from '../data';
import { personCheckedBy, verifierFor } from '../logic/rules';
import { nameOf } from '../ui';
import { t } from '../i18n';

// Small fixed "random" so the dots look scattered but never move between renders.
const rand = (a: number, b: number) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const TRAIL = ['sand', 'gray', 'terra', 'sage', 'yellow'];

/**
 * The check circle as a ring of dots around a soft sphere. People are the big
 * dots. Between two people the dots grow toward the one being checked, so the
 * ring reads in the direction of "checks".
 */
export function CircleView({ g, order, me }: { g: Group; order: string[]; me: string }) {
  const uid = useId().replace(/:/g, '');
  const n = order.length;
  if (n === 0) return null;
  const inCircle = order.includes(me);
  const checker = inCircle && n > 1 ? verifierFor(order, me) : null;
  const checks = inCircle && n > 1 ? personCheckedBy(order, me) : null;

  const R = 112;
  const node = n > 12 ? 10 : n > 7 ? 14 : 18;
  const showNames = n <= 12;
  const ang = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const pt = (a: number, r = R) => [150 + r * Math.cos(a), 150 + r * Math.sin(a)];

  // Dot trails between neighbours.
  const dots: ReactElement[] = [];
  if (n > 1) {
    const seg = (2 * Math.PI) / n;
    const pad = (node + 9) / R;
    const span = seg - 2 * pad;
    const k = Math.max(2, Math.floor((span * R) / 10));
    order.forEach((from, i) => {
      const to = order[(i + 1) % n];
      const role = to === me ? 'in' : from === me ? 'out' : '';
      for (let j = 0; j < k; j++) {
        const f = k === 1 ? 0.5 : j / (k - 1);
        const a = ang(i) + pad + span * f;
        const r = R + (rand(i, j) - 0.5) * 7;
        const [x, y] = pt(a, r);
        const size = (2 + f * 4) * (0.6 + rand(j, i) * 0.75);
        const tone = role === 'in' ? 'sage' : role === 'out' ? 'yellow' : TRAIL[Math.floor(rand(i + 3, j + 7) * TRAIL.length)];
        dots.push(
          <circle key={`${i}-${j}`} cx={x.toFixed(1)} cy={y.toFixed(1)} r={size.toFixed(2)}
            className={`cv-dot ${role ? 'hot' : ''}`} style={{ fill: `var(--${tone})` }} />,
        );
      }
    });
  }

  return (
    <figure className="cv">
      <svg viewBox="-50 -20 400 340" role="img"
        aria-label={order.map((m, i) => `${nameOf(g, m)} → ${nameOf(g, order[(i + 1) % n])}`).join(', ')}>
        <defs>
          <radialGradient id={`cv-orb-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" style={{ stopColor: 'var(--text)', stopOpacity: 1 }} />
            <stop offset="58%" style={{ stopColor: 'var(--text)', stopOpacity: 0.96 }} />
            <stop offset="72%" style={{ stopColor: 'var(--text)', stopOpacity: 0.78 }} />
            <stop offset="80%" style={{ stopColor: 'var(--muted)', stopOpacity: 0.55 }} />
            <stop offset="100%" style={{ stopColor: 'var(--muted)', stopOpacity: 0 }} />
          </radialGradient>
          <filter id={`cv-grain-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
            <feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="2" seed="4" result="noise" />
            <feColorMatrix in="noise" type="saturate" values="0" result="mono" />
            <feComponentTransfer in="mono" result="soft"><feFuncA type="linear" slope="0.12" /></feComponentTransfer>
            <feComposite in="soft" in2="SourceGraphic" operator="in" result="grain" />
            <feMerge><feMergeNode in="SourceGraphic" /><feMergeNode in="grain" /></feMerge>
          </filter>
        </defs>

        <circle cx="150" cy="150" r={n > 1 ? 82 : 64} fill={`url(#cv-orb-${uid})`} filter={`url(#cv-grain-${uid})`} className="cv-orb" />
        <text x="150" y="150" dy=".35em" textAnchor="middle" className="cv-center">
          {g.name.length > 14 ? g.name.slice(0, 13) + '…' : g.name}
        </text>

        {dots}

        {order.map((m, i) => {
          const a = ang(i);
          const [x, y] = pt(a);
          const [lx, ly] = pt(a, R + node + 12);
          const cos = Math.cos(a);
          const anchor = Math.abs(cos) < 0.3 ? 'middle' : cos > 0 ? 'start' : 'end';
          const role = m === me ? 'me' : m === checker ? 'checker' : m === checks ? 'checks' : '';
          const name = nameOf(g, m);
          return (
            <g key={m} className={`cv-node ${role}`}>
              <circle cx={x} cy={y} r={node} />
              <text x={x} y={y} dy=".35em" textAnchor="middle" className="cv-init" style={{ fontSize: node * 0.9 }}>
                {[...name][0]?.toUpperCase()}
              </text>
              {showNames && (
                <text x={lx} y={ly} dy=".35em" textAnchor={anchor} className="cv-name">
                  {name.length > 10 ? name.slice(0, 9) + '…' : name}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {checker && checks && (
        <figcaption>
          <span className="cv-key checker" /> {t('{name} checks you', { name: nameOf(g, checker) })}
          <span className="cv-sep" />
          <span className="cv-key checks" /> {t('You check {name}', { name: nameOf(g, checks) })}
        </figcaption>
      )}
    </figure>
  );
}
