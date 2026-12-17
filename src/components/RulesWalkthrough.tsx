import { ReactNode, useEffect, useState } from 'react';
import { Group } from '../data';
import { personCheckedBy, verifierFor } from '../logic/rules';
import { nameOf, penaltyText } from '../ui';

interface Step { kicker: string; big: ReactNode; title: string; body: ReactNode; example?: ReactNode }

/** The group rules, one at a time, ending with the signature. */
export function RulesWalkthrough({ g, me, busy, onSign }: { g: Group; me: string; busy: boolean; onSign: () => void }) {
  const r = g.rules;
  const order = g.members;
  const checker = order.length > 1 ? nameOf(g, verifierFor(order, me)) : 'a friend';
  const checks = order.length > 1 ? nameOf(g, personCheckedBy(order, me)) : 'a friend';

  const steps: Step[] = [
    {
      kicker: 'Plan', big: <>{r.planByHour}:00</>, title: 'Plan your day early',
      body: <>Add today's to-dos before <b>{r.planByHour}:00</b> in the morning. Or plan the night before, anytime.</>,
      example: <>At 9:30 you add “Run 5 km” for today. ✓<br />At 11:00 it's too late for today, so plan it for tomorrow.</>,
    },
    {
      kicker: 'Prove', big: '📷', title: 'Prove it with photos',
      body: <>Each to-do needs at least one photo. Daily ones by <b>midnight</b>. Long-term ones by their own date.</>,
      example: <>“Read 30 pages”: a photo of the page you stopped on.</>,
    },
    {
      kicker: 'Check', big: <span className="wt-circle"><b>{checker}</b><i>→</i><b>you</b><i>→</i><b>{checks}</b></span>,
      title: 'A friend checks you',
      body: <>Everyone is checked by the person before them in the circle. Right now <b>{checker}</b> checks you, and you check <b>{checks}</b>.</>,
      example: <>The circle is set when the group starts, so it can still change if someone joins.</>,
    },
    {
      kicker: 'Second chance', big: '6h', title: 'One second chance',
      body: <>If your proof is rejected, you get <b>one</b> resubmit within <b>6 hours</b>. Rejected again, it counts as failed.</>,
      example: <>“That looks like takeout.” You send a photo of the pan. ✓</>,
    },
    {
      kicker: 'Silence', big: '24h', title: 'No answer means yes',
      body: <>If your checker doesn't answer within <b>24 hours</b>, your proof is approved automatically.</>,
      example: <>So nobody gets a penalty because a friend was busy.</>,
    },
    {
      kicker: 'Penalty', big: penaltyText(r), title: 'The penalty',
      body: <>Each missed or failed to-do costs <b>{penaltyText(r)}</b>.{r.penaltyText ? <> {r.penaltyText}</> : null}</>,
      example: <>Due only keeps the record. Paying happens between you, and someone else marks it paid.</>,
    },
  ];

  const [i, setI] = useState(0);
  const last = steps.length; // the signature step
  // rules changed by the owner: start over
  useEffect(() => { setI(0); }, [r.planByHour, r.penaltyAmount, r.penaltyUnit, r.penaltyText]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input,textarea,select')) return;
      if (e.key === 'ArrowRight' && i < last) setI(i + 1);
      if (e.key === 'ArrowLeft' && i > 0) setI(i - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [i, last]);

  return (
    <div className="card wt">
      <div className="wt-bar" aria-hidden="true">
        {[...steps, null].map((_, k) => (
          <button key={k} className={k < i ? 'done' : k === i ? 'on' : ''} onClick={() => k <= i && setI(k)} tabIndex={-1} />
        ))}
      </div>
      <p className="wt-count muted small">{i < last ? `Rule ${i + 1} of ${steps.length}` : 'Last step'}</p>

      {i < last ? (
        <div className="wt-step" key={i}>
          <p className="wt-kicker">{steps[i].kicker}</p>
          <div className="wt-big">{steps[i].big}</div>
          <h3 className="wt-title">{steps[i].title}</h3>
          <p className="wt-body">{steps[i].body}</p>
          {steps[i].example && <p className="wt-example">{steps[i].example}</p>}
          <div className="wt-nav">
            {i > 0 ? <button className="link" onClick={() => setI(i - 1)}>Back</button> : <span />}
            <button className="btn primary wt-next" onClick={() => setI(i + 1)}>Got it</button>
          </div>
        </div>
      ) : (
        <div className="wt-step" key="sign">
          <p className="wt-kicker">Sign</p>
          <h3 className="wt-title">Ready to sign?</h3>
          <ul className="wt-summary">
            <li>Plan before <b>{r.planByHour}:00</b></li>
            <li>Photos by <b>midnight</b></li>
            <li><b>{checker}</b> checks you</li>
            <li>One resubmit in <b>6h</b></li>
            <li>No answer in <b>24h</b> = approved</li>
            <li>Miss = <b>{penaltyText(r)}</b></li>
          </ul>
          <p className="muted small">Once everyone signs and the group starts, the rules are locked.</p>
          <button className="btn primary block" disabled={busy} onClick={onSign}>I agree — sign the rules</button>
          <button className="link center-block" onClick={() => setI(0)}>Read again</button>
        </div>
      )}
    </div>
  );
}
