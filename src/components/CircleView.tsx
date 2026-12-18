import { CSSProperties, PointerEvent, ReactElement, useRef, useState } from 'react';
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
/** How far (px) an element drifts with the pointer; bigger = feels closer. */
const depth = (d: number) => ({ '--d': d } as CSSProperties);

const cut = (s: string, n: number) => ([...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s);

/**
 * The check circle as a ring of dots around a solid disc. People are the big
 * dots; between two people the dots grow toward the one being checked.
 * Tap (or hover) a person: the disc shows who checks them and whom they check,
 * and their two trails light up and pulse in the direction of checking.
 */
export function CircleView({ g, order, me }: { g: Group; order: string[]; me: string }) {
  const n = order.length;
  const [picked, setPicked] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  if (n === 0) return null;

  // Parallax: the pointer position (-1..1) goes into CSS variables, no re-render.
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const el = svg.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', (((e.clientX - r.left) / r.width - 0.5) * 2).toFixed(3));
    el.style.setProperty('--my', (((e.clientY - r.top) / r.height - 0.5) * 2).toFixed(3));
  };
  const rest = () => { svg.current?.style.setProperty('--mx', '0'); svg.current?.style.setProperty('--my', '0'); };

  const inCircle = order.includes(me);
  const focus = hover ?? (picked && order.includes(picked) ? picked : inCircle ? me : order[0]);
  const checker = n > 1 ? verifierFor(order, focus) : null;
  const checks = n > 1 ? personCheckedBy(order, focus) : null;
  const myChecker = inCircle && n > 1 ? verifierFor(order, me) : null;
  const myChecks = inCircle && n > 1 ? personCheckedBy(order, me) : null;

  const R = 112;
  const node = n > 12 ? 10 : n > 7 ? 14 : 18;
  const showNames = n <= 12;
  const ang = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const pt = (a: number, r = R) => [150 + r * Math.cos(a), 150 + r * Math.sin(a)];

  const dots: ReactElement[] = [];
  if (n > 1) {
    const seg = (2 * Math.PI) / n;
    const pad = (node + 9) / R;
    const span = seg - 2 * pad;
    const k = Math.max(2, Math.floor((span * R) / 10));
    order.forEach((from, i) => {
      const to = order[(i + 1) % n];
      const role = to === focus ? 'in' : from === focus ? 'out' : '';
      for (let j = 0; j < k; j++) {
        const f = j / (k - 1);
        const a = ang(i) + pad + span * f;
        const r = R + (rand(i, j) - 0.5) * 7;
        const [x, y] = pt(a, r);
        const size = (2 + f * 4) * (0.6 + rand(j, i) * 0.75);
        const tone = role === 'in' ? 'sage' : role === 'out' ? 'yellow' : TRAIL[Math.floor(rand(i + 3, j + 7) * TRAIL.length)];
        dots.push(
          <g key={`${i}-${j}`} className="cv-par" style={depth(2 + rand(i + 11, j + 5) * 8)}>
            <circle cx={x.toFixed(1)} cy={y.toFixed(1)} r={size.toFixed(2)}
              className={`cv-dot${role ? ' hot' : ''}`}
              style={{ fill: `var(--${tone})`, animationDelay: role ? `${(j / k) * 1.2}s` : undefined }} />
          </g>,
        );
      }
    });
  }

  const pick = (m: string) => setPicked(m === focus && !hover ? null : m);
  const disc = n > 1 ? 74 : 60;

  return (
    <figure className="cv">
      <svg ref={svg} viewBox="-50 -20 400 340" role="group" onPointerMove={move} onPointerLeave={rest}
        aria-label={order.map((m, i) => `${nameOf(g, m)} → ${nameOf(g, order[(i + 1) % n])}`).join(', ')}>
        <defs>
          <filter id="cv-shade" x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#000" floodOpacity=".16" />
          </filter>
          <filter id="cv-shade-big" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="10" stdDeviation="9" floodColor="#000" floodOpacity=".2" />
          </filter>
        </defs>
        <g className="cv-par" style={depth(-5)}>
          <circle cx="150" cy="150" r={disc} className="cv-orb" filter="url(#cv-shade-big)" />
        </g>
        <g className="cv-par" style={depth(-8)}>
        <g className="cv-center" key={focus}>
          <text x="150" y={checker ? 124 : 146} dy=".35em" textAnchor="middle" className="cv-c-name">
            {cut(nameOf(g, focus), 9)}
          </text>
          {focus === me && <text x="150" y={checker ? 145 : 168} dy=".35em" textAnchor="middle" className="cv-c-sub">{t('(you)')}</text>}
          {checker && checks && (
            <>
              <circle cx="100" cy="168" r="4" className="cv-c-key in" />
              <text x="108" y="168" dy=".35em" className="cv-c-line">{t('Checked by {name}', { name: cut(nameOf(g, checker), 8) })}</text>
              <circle cx="100" cy="186" r="4" className="cv-c-key out" />
              <text x="108" y="186" dy=".35em" className="cv-c-line">{t('Checks {name}', { name: cut(nameOf(g, checks), 8) })}</text>
            </>
          )}
        </g>
        </g>

        {dots}

        {order.map((m, i) => {
          const a = ang(i);
          const [x, y] = pt(a);
          const [lx, ly] = pt(a, R + node + 12);
          const cos = Math.cos(a);
          const anchor = Math.abs(cos) < 0.3 ? 'middle' : cos > 0 ? 'start' : 'end';
          const role = m === focus ? 'focus' : m === checker ? 'checker' : m === checks ? 'checks' : '';
          const name = nameOf(g, m);
          return (
            <g key={m} className="cv-par" style={depth(9 + rand(i, 2) * 5)}>
            <g className={`cv-node ${role}${m === me ? ' self' : ''}`}
              role="button" tabIndex={0} aria-pressed={m === focus} aria-label={name}
              onClick={() => pick(m)}
              onMouseEnter={() => setHover(m)} onMouseLeave={() => setHover(null)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(m); } }}>
              <circle cx={x} cy={y} r={node + 10} className="cv-hit" />
              {m === me && m !== focus && <circle cx={x} cy={y} r={node + 4} className="cv-ring" />}
              <circle cx={x} cy={y} r={node} className="cv-face" filter="url(#cv-shade)" />
              <text x={x} y={y} dy=".35em" textAnchor="middle" className="cv-init" style={{ fontSize: node * 0.9 }}>
                {[...name][0]?.toUpperCase()}
              </text>
              {showNames && (
                <text x={lx} y={ly} dy=".35em" textAnchor={anchor} className="cv-name">{cut(name, 10)}</text>
              )}
            </g>
            </g>
          );
        })}
      </svg>
      {n > 2 && <p className="cv-hint">{t('Tap a name to see who checks them.')}</p>}
      {myChecker && myChecks && (
        <figcaption>
          <span className="cv-key checker" /> {t('{name} checks you', { name: nameOf(g, myChecker) })}
          <span className="cv-sep" />
          <span className="cv-key checks" /> {t('You check {name}', { name: nameOf(g, myChecks) })}
        </figcaption>
      )}
    </figure>
  );
}
