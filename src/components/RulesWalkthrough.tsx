import { ReactNode, useEffect, useState } from 'react';
import { Group } from '../data';
import { circleOf, personCheckedBy, verifierFor } from '../logic/rules';
import { CircleView } from './CircleView';
import { nameOf, penaltyText } from '../ui';
import { t } from '../i18n';

interface Step { title: string; say: ReactNode; example: ReactNode }

const pad = (n: number) => String(n).padStart(2, '0');

/** The group rules, one at a time, each with an example, ending with the signature. */
export function RulesWalkthrough({ g, me, busy, onSign }: { g: Group; me: string; busy: boolean; onSign: () => void }) {
  const r = g.rules;
  const order = circleOf(g.members, g.teacherId);
  const isClass = g.mode === 'class';
  const checker = order.length > 1 ? nameOf(g, verifierFor(order, me)) : t('A friend');
  const checks = order.length > 1 ? nameOf(g, personCheckedBy(order, me)) : t('a friend');
  const plan = `${pad(r.planByHour)}:00`;
  const fine = penaltyText(r);

  const steps: Step[] = [
    {
      title: t('Plan by {time}.', { time: plan }),
      say: t("Add today's to-dos before {time}. After that, you can only add them for tomorrow.", { time: plan }),
      example: (
        <>
          <div className="ex"><span className="l">{t('To do · today')}</span><span className="t">{t('Math: 10 pages of the study guide')}</span><span className="r">{t('by {time}', { time: plan })}</span></div>
          <div className="ex gray"><span className="l">{t('After {time} · tomorrow', { time: plan })}</span><span className="t">{t('English: review 50 vocab words')}</span><span className="r" /></div>
        </>
      ),
    },
    {
      title: t('Send photo proof.'),
      say: t('Send photos for each to-do by midnight. Long-term to-dos: by their due date.'),
      example: <div className="ex-photos"><i /><i /><i /></div>,
    },
    {
      title: t('Who checks you.'),
      say: t("{checker} checks your photos. You check {checks}'s.", { checker, checks }),
      example: (
        order.length > 1 ? <CircleView g={g} order={order} me={me} /> : (
          <div className="wt-circle">
            <span>{checker}</span><i>→</i><span className="me">{t('You')}</span><i>→</i><span>{checks}</span>
          </div>
        )
      ),
    },
    {
      title: t('One resubmit.'),
      say: t('If your photos are rejected, you can resubmit once within 6 hours. A second rejection counts as a miss.'),
      example: (
        <>
          <div className="ex yellow"><span className="l">{t('Rejected · resubmit')}</span><span className="t">{t('Korean history: review chapter 3')}</span><span className="r">{t('{time} left', { time: t('{h}h', { h: 6 }) })}</span></div>
          <div className="ex terra"><span className="l">{t('Rejected twice')}</span><span className="t">{t('Missed')}</span><span className="r">{fine}</span></div>
        </>
      ),
    },
    {
      title: t('Auto-approve.'),
      say: isClass
        ? t("If your checker doesn't respond within 24 hours, your to-do is approved, and your checker loses 1 point.")
        : t("If your checker doesn't respond within 24 hours, your to-do is approved, and your checker pays the penalty."),
      example: (
        <>
          <div className="ex gray"><span className="l">{t('Sent · waiting')}</span><span className="t">{t('English: one mock test')}</span><span className="r">{t('{h}h', { h: 24 })}</span></div>
          <div className="ex sage"><span className="l">{t('Approved · auto')}</span><span className="t">{t('English: one mock test')}</span><span className="r">✓</span></div>
          <div className="ex terra"><span className="l">{t('Not checked')} · {checker}</span><span className="t">{t("Didn't check")}</span><span className="r">{isClass ? '−1' : fine}</span></div>
        </>
      ),
    },
    isClass ? {
      title: t('Points.'),
      say: t('Each approved to-do earns 1 point. Missed or failed to-dos are recorded. Your teacher sees both.'),
      example: (
        <>
          <div className="ex sage"><span className="l">{t('Approved')}</span><span className="t">{t('Science: 20 workbook questions')}</span><span className="r">+1</span></div>
          <div className="ex terra"><span className="l">{t('Missed')}</span><span className="t">{t('Math: 10 pages of the study guide')}</span><span className="r">0</span></div>
        </>
      ),
    } : {
      title: t('Penalty.'),
      say: <>{t('Each missed or failed to-do costs {amount}.', { amount: fine })}{r.penaltyText ? <> {r.penaltyText}</> : null}</>,
      example: <div><div className="ex-big">{fine}</div><p className="muted small">{t('per miss')}</p></div>,
    },
  ];

  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const last = steps.length; // the signature step
  const go = (k: number) => { setDir(k < i ? -1 : 1); setI(k); };
  // rules changed by the owner: start over
  useEffect(() => { setI(0); }, [r.planByHour, r.penaltyAmount, r.penaltyUnit, r.penaltyText]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input,textarea,select')) return;
      if (e.key === 'ArrowRight' && i < last) { setDir(1); setI(i + 1); }
      if (e.key === 'ArrowLeft' && i > 0) { setDir(-1); setI(i - 1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [i, last]);

  const stepClass = `wt-step${dir < 0 ? ' back' : ''}`;

  return (
    <div className="card wt">
      <div className="wt-bar" aria-hidden="true">
        {[...steps, null].map((_, k) => (
          <button key={k} className={k < i ? 'done' : k === i ? 'on' : ''} onClick={() => k <= i && go(k)} tabIndex={-1} />
        ))}
      </div>

      {i < last ? (
        <div className={stepClass} key={i}>
          <div className="wt-n"><b>{pad(i + 1)}</b><span>/ {pad(steps.length)}</span></div>
          <h2>{steps[i].title}</h2>
          <p className="say">{steps[i].say}</p>
          <p className="ex-lab">{t('Example')}</p>
          <div className="ex-box">{steps[i].example}</div>
          <div className="wt-nav">
            {i > 0 ? <button className="link" onClick={() => go(i - 1)}>‹ {t('Back')}</button> : <span />}
            <button className="btn primary wt-next" onClick={() => go(i + 1)}>{t('Next')} →</button>
          </div>
        </div>
      ) : (
        <div className={stepClass} key="sign">
          <h2 style={{ marginTop: 30 }}>{t('Sign the rules')}</h2>
          <ol className="wt-sum">
            {steps.map((s) => <li key={s.title}>{s.title}</li>)}
          </ol>
          <div className="wt-nav">
            <button className="link" onClick={() => go(i - 1)}>‹ {t('Back')}</button>
            <button className="btn primary" disabled={busy} onClick={onSign}>{t('Agree and sign')}</button>
          </div>
        </div>
      )}
    </div>
  );
}
