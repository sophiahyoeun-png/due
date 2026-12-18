import { Group } from '../data';
import { personCheckedBy, verifierFor } from '../logic/rules';
import { nameOf } from '../ui';
import { t } from '../i18n';

/**
 * The check circle drawn as a ring. Each arrow goes from a checker to the
 * person they check, so you can see at a glance who checks whom.
 */
export function CircleView({ g, order, me }: { g: Group; order: string[]; me: string }) {
  const n = order.length;
  if (n === 0) return null;
  const inCircle = order.includes(me);
  const checker = inCircle && n > 1 ? verifierFor(order, me) : null;
  const checks = inCircle && n > 1 ? personCheckedBy(order, me) : null;

  const R = 108;
  const node = n > 12 ? 11 : n > 7 ? 15 : 19;
  const showNames = n <= 12;
  const ang = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const pt = (a: number, r = R) => [150 + r * Math.cos(a), 150 + r * Math.sin(a)];

  // Arc from node i (checker) to node i+1 (checked), clockwise, stopping short of both dots.
  const gap = (node + 5) / R;
  const arcs = n > 1 ? order.map((from, i) => {
    const to = order[(i + 1) % n];
    const a1 = ang(i) + gap;
    const a2 = ang(i) + (2 * Math.PI) / n - gap;
    const [x1, y1] = pt(a1);
    const [x2, y2] = pt(a2);
    const large = a2 - a1 > Math.PI ? 1 : 0;
    const hot = from === me || to === me;
    return (
      <path key={from} d={`M${x1.toFixed(1)} ${y1.toFixed(1)} A${R} ${R} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`}
        className={hot ? 'cv-arc hot' : 'cv-arc'} markerEnd={hot ? 'url(#cv-head-hot)' : 'url(#cv-head)'} />
    );
  }) : null;

  return (
    <figure className="cv">
      <svg viewBox="-50 -20 400 340" role="img"
        aria-label={order.map((m, i) => `${nameOf(g, m)} → ${nameOf(g, order[(i + 1) % n])}`).join(', ')}>
        <defs>
          <marker id="cv-head" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" className="cv-head" />
          </marker>
          <marker id="cv-head-hot" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" className="cv-head hot" />
          </marker>
        </defs>
        {arcs}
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
