import { PointerEvent, useRef, useState } from 'react';
import { Group } from '../data';
import { achievement, personCheckedBy, Todo, verifierFor } from '../logic/rules';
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
 * The pointer gently pushes nearby circles away; only the circle under it changes.
 * Tap a person to see who checks them, whom they check and (with to-dos) their
 * track record: the share of finished to-dos that were done.
 */
export function CircleView({ g, order, me, todos, now }: { g: Group; order: string[]; me: string; todos?: Todo[]; now?: number }) {
  const n = order.length;
  const [picked, setPicked] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [ptr, setPtr] = useState<[number, number] | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const frame = useRef(0);
  if (n === 0) return null;

  const inCircle = order.includes(me);
  // The tapped person (or you) decides the colours; hovering only changes the one circle.
  const sel = picked && order.includes(picked) ? picked : inCircle ? me : order[0];
  const focus = hover ?? sel; // whose details the middle shows
  const checker = n > 1 ? verifierFor(order, sel) : null;
  const checks = n > 1 ? personCheckedBy(order, sel) : null;
  const fChecker = n > 1 ? verifierFor(order, focus) : null;
  const fChecks = n > 1 ? personCheckedBy(order, focus) : null;
  const rec = todos && now ? achievement(todos, focus, now) : null;
  const myChecker = inCircle && n > 1 ? verifierFor(order, me) : null;
  const myChecks = inCircle && n > 1 ? personCheckedBy(order, me) : null;

  const R = 122;
  const spacing = (2 * Math.PI * R) / n;
  const base = Math.min(spacing * 0.62, 27);
  const showNames = n <= 12;
  const ang = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const pt = (a: number, r = R): [number, number] => [C + r * Math.cos(a), C + r * Math.sin(a)];
  const sizes = order.map((_, i) => base * (0.8 + rand(i, 9) * 0.45));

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

  const pick = (m: string) => setPicked(m === sel ? null : m);
  // Draw the focused person last so they sit on top of their neighbours.
  const drawOrder = order.map((m, i) => ({ m, i })).sort((a, b) => Number(a.m === sel || a.m === hover) - Number(b.m === sel || b.m === hover));

  return (
    <figure className="cv">
      <svg ref={svg} viewBox="-50 -20 400 340" role="group" onPointerMove={move} onPointerLeave={() => setPtr(null)}
        aria-label={order.map((m, i) => `${nameOf(g, m)} → ${nameOf(g, order[(i + 1) % n])}`).join(', ')}>
        <defs>
          <filter id="cv-shade" x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow dx="0" dy="3" stdDeviation="3.5" floodColor="#000" floodOpacity=".18" />
          </filter>
        </defs>

        <g className="cv-center" key={focus}>
          <text x={C} y={rec ? 96 : 122} dy=".35em" textAnchor="middle" className="cv-c-name">{cut(nameOf(g, focus), 9)}</text>
          {rec && (rec.pct === null
            ? <text x={C} y={136} dy=".35em" textAnchor="middle" className="cv-c-sub">{t('No finished to-dos yet.')}</text>
            : <>
              <text x={C} y={134} dy=".35em" textAnchor="middle" className="cv-c-pct">{rec.pct}%</text>
              <text x={C} y={160} dy=".35em" textAnchor="middle" className="cv-c-sub">{t('{n} of {total} done', { n: rec.done, total: rec.total })}</text>
            </>)}
          {!rec && focus === me && <text x={C} y={142} dy=".35em" textAnchor="middle" className="cv-c-sub">{t('(you)')}</text>}
          {fChecker && fChecks && (
            <>
              <circle cx={C - 52} cy={rec ? 184 : 168} r="4.5" className="cv-c-key in" />
              <text x={C - 44} y={rec ? 184 : 168} dy=".35em" className="cv-c-line">{t('Checked by {name}', { name: cut(nameOf(g, fChecker), 8) })}</text>
              <circle cx={C - 52} cy={rec ? 201 : 186} r="4.5" className="cv-c-key out" />
              <text x={C - 44} y={rec ? 201 : 186} dy=".35em" className="cv-c-line">{t('Checks {name}', { name: cut(nameOf(g, fChecks), 8) })}</text>
            </>
          )}
          {rec && rec.unchecked > 0 && (
            <text x={C} y={220} dy=".35em" textAnchor="middle" className="cv-c-warn">{t('Missed checks: {n}', { n: rec.unchecked })}</text>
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
          const role = m === sel ? 'focus' : m === checker ? 'checker' : m === checks ? 'checks' : '';
          const name = nameOf(g, m);
          return (
            <g key={m} className="cv-move" style={{ transform: `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)` }}>
              <g className={`cv-node ${role}${m === me ? ' self' : ''}${m === hover ? ' hover' : ''}`}
                role="button" tabIndex={0} aria-pressed={m === sel} aria-label={name}
                onClick={() => pick(m)}
                onMouseEnter={() => setHover(m)} onMouseLeave={() => setHover(null)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(m); } }}>
                {m === me && m !== sel && <circle cx={x} cy={y} r={size + 4} className="cv-ring" />}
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
