import { PointerEvent, useRef, useState } from 'react';
import { Group } from '../data';
import { personCheckedBy, verifierFor } from '../logic/rules';
import { nameOf } from '../ui';
import { t } from '../i18n';

// Small fixed "random" so sizes look natural but never change between renders.
const rand = (a: number, b: number) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const cut = (s: string, n: number) => ([...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s);

const C = 150; // centre of the drawing
const PUSH_R = 80; // how close the pointer must be to move a circle
const PUSH_MAX = 16; // how far a circle moves away from the pointer

/**
 * The check circle: one circle per person, in a ring. Neighbours may overlap.
 * Arrows inside the ring point from each checker to the person they check.
 * The pointer gently pushes nearby circles away. Tap (or hover) a person to see
 * who checks them and whom they check.
 */
export function CircleView({ g, order, me }: { g: Group; order: string[]; me: string }) {
  const n = order.length;
  const [picked, setPicked] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [ptr, setPtr] = useState<[number, number] | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const frame = useRef(0);
  if (n === 0) return null;

  const inCircle = order.includes(me);
  const focus = hover ?? (picked && order.includes(picked) ? picked : inCircle ? me : order[0]);
  const checker = n > 1 ? verifierFor(order, focus) : null;
  const checks = n > 1 ? personCheckedBy(order, focus) : null;
  const myChecker = inCircle && n > 1 ? verifierFor(order, me) : null;
  const myChecks = inCircle && n > 1 ? personCheckedBy(order, me) : null;

  const R = 122;
  const spacing = (2 * Math.PI * R) / n;
  const base = Math.min(spacing * 0.62, 27);
  const showNames = n <= 12;
  const ang = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const pt = (a: number, r = R): [number, number] => [C + r * Math.cos(a), C + r * Math.sin(a)];
  const sizes = order.map((_, i) => base * (0.8 + rand(i, 9) * 0.45));
  const maxSize = Math.max(...sizes);

  // The pointer, in drawing units.
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const el = svg.current;
    const m = el?.getScreenCTM();
    if (!el || !m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => setPtr([p.x, p.y]));
  };
  const push = (x: number, y: number): [number, number] => {
    if (!ptr) return [0, 0];
    const dx = x - ptr[0];
    const dy = y - ptr[1];
    const d = Math.hypot(dx, dy) || 1;
    if (d > PUSH_R) return [0, 0];
    const f = ((PUSH_R - d) / PUSH_R) * PUSH_MAX;
    return [(dx / d) * f, (dy / d) * f];
  };

  // Arrows on an inner track, one per pair, in the middle of each gap.
  const Ra = R - maxSize - 14;
  const seg = (2 * Math.PI) / n;
  const arrows = n > 1 ? order.map((from, i) => {
    const to = order[(i + 1) % n];
    const hot = from === focus || to === focus;
    const half = Math.min(seg * 0.28, 0.5);
    const mid = ang(i) + seg / 2;
    const [x1, y1] = pt(mid - half, Ra);
    const [x2, y2] = pt(mid + half, Ra);
    return (
      <path key={from} d={`M${x1.toFixed(1)} ${y1.toFixed(1)} A${Ra} ${Ra} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`}
        className={`cv-arrow${hot ? ' hot' : ''}`} markerEnd={`url(#cv-head${hot ? '-hot' : ''})`} />
    );
  }) : null;

  const pick = (m: string) => setPicked(m === focus && !hover ? null : m);
  // Draw the focused person last so they sit on top of their neighbours.
  const drawOrder = order.map((m, i) => ({ m, i })).sort((a, b) => Number(a.m === focus) - Number(b.m === focus));

  return (
    <figure className="cv">
      <svg ref={svg} viewBox="-50 -20 400 340" role="group" onPointerMove={move} onPointerLeave={() => setPtr(null)}
        aria-label={order.map((m, i) => `${nameOf(g, m)} → ${nameOf(g, order[(i + 1) % n])}`).join(', ')}>
        <defs>
          <filter id="cv-shade" x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow dx="0" dy="3" stdDeviation="3.5" floodColor="#000" floodOpacity=".18" />
          </filter>
          <marker id="cv-head" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" className="cv-head" />
          </marker>
          <marker id="cv-head-hot" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" className="cv-head hot" />
          </marker>
        </defs>

        {arrows}

        <g className="cv-center" key={focus}>
          <text x={C} y={checker ? 126 : 146} dy=".35em" textAnchor="middle" className="cv-c-name">{cut(nameOf(g, focus), 9)}</text>
          {focus === me && <text x={C} y={checker ? 146 : 166} dy=".35em" textAnchor="middle" className="cv-c-sub">{t('(you)')}</text>}
          {checker && checks && (
            <>
              <circle cx={C - 50} cy="168" r="4.5" className="cv-c-key in" />
              <text x={C - 42} y="168" dy=".35em" className="cv-c-line">{t('Checked by {name}', { name: cut(nameOf(g, checker), 8) })}</text>
              <circle cx={C - 50} cy="186" r="4.5" className="cv-c-key out" />
              <text x={C - 42} y="186" dy=".35em" className="cv-c-line">{t('Checks {name}', { name: cut(nameOf(g, checks), 8) })}</text>
            </>
          )}
        </g>

        {drawOrder.map(({ m, i }) => {
          const a = ang(i);
          const [x, y] = pt(a);
          const size = sizes[i];
          const [px, py] = push(x, y);
          const [lx, ly] = pt(a, R + size + 10);
          const cos = Math.cos(a);
          const anchor = Math.abs(cos) < 0.3 ? 'middle' : cos > 0 ? 'start' : 'end';
          const role = m === focus ? 'focus' : m === checker ? 'checker' : m === checks ? 'checks' : '';
          const name = nameOf(g, m);
          return (
            <g key={m} className="cv-move" style={{ transform: `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)` }}>
              <g className={`cv-node ${role}${m === me ? ' self' : ''}`}
                role="button" tabIndex={0} aria-pressed={m === focus} aria-label={name}
                onClick={() => pick(m)}
                onMouseEnter={() => setHover(m)} onMouseLeave={() => setHover(null)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(m); } }}>
                {m === me && m !== focus && <circle cx={x} cy={y} r={size + 4} className="cv-ring" />}
                <circle cx={x} cy={y} r={size} className="cv-face" filter="url(#cv-shade)" />
                <text x={x} y={y} dy=".35em" textAnchor="middle" className="cv-init" style={{ fontSize: Math.min(size * 0.8, 18) }}>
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
