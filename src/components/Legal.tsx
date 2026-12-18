import { useState } from 'react';
import { TERMS_VERSION } from '../logic/signup';
import { t, tn } from '../i18n';

type Which = 'terms' | 'privacy';

/** Terms of Use and Privacy Policy, in plain words. Opens as a sheet over any screen. */
export function LegalSheet({ start = 'terms', onClose }: { start?: Which; onClose: () => void }) {
  const [which, setWhich] = useState<Which>(start);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet legal" role="dialog" aria-modal="true" aria-label={t('Terms and privacy')} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div className="seg grow">
            <button className={which === 'terms' ? 'on' : ''} onClick={() => setWhich('terms')}>{t('Terms of Use')}</button>
            <button className={which === 'privacy' ? 'on' : ''} onClick={() => setWhich('privacy')}>{t('Privacy & photos')}</button>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label={t('Close')}>✕</button>
        </div>
        {which === 'terms' ? <Terms /> : <Privacy />}
        <p className="muted small">{t('Version {v}. If these change, we will ask you to agree again.', { v: TERMS_VERSION })}</p>
      </div>
    </div>
  );
}

function Terms() {
  return (
    <div className="legal-body">
      <h2>{t('Terms of Use')}</h2>
      <p>{t('solid-arity is a small, free app for 2 or more friends to keep each other accountable. By making an account you agree to these terms.')}</p>
      <h3>{t('Your account')}</h3>
      <ul>
        <li>{t('Use your real email. You must confirm it before you can use solid-arity.')}</li>
        <li>{t('One account per person. Keep your password to yourself.')}</li>
        <li>{t("You must be 14 or older, or have a parent's or guardian's permission.")}</li>
      </ul>
      <h3>{t('Photos you upload')}</h3>
      <ul>
        <li>{t('Only upload photos you took or have the right to share.')}</li>
        <li>{t("Don't upload photos of other people without their permission, and never of anyone's private moments.")}</li>
        <li>{tn('No nudity, violence, hate, or anything illegal. Use {report} if you see something wrong.', { report: <b>{t('Report photo')}</b> })}</li>
        <li>{t('You keep all rights to your photos. You only let solid-arity store them and show them to your group so they can check your proof.')}</li>
      </ul>
      <h3>{t('Penalties')}</h3>
      <ul>
        <li>{t('Your group agrees on its own penalty. solid-arity only keeps the record of who owes what.')}</li>
        <li>{t('solid-arity never handles money. Paying is between you and your friends.')}</li>
      </ul>
      <h3>{t('Other things')}</h3>
      <ul>
        <li>{t('We may remove photos or accounts that break these rules.')}</li>
        <li>{t("solid-arity is offered as it is, for free. We try hard to keep it working, but can't promise it never breaks or loses data.")}</li>
        <li>{t('You can stop using solid-arity and delete your account at any time (Me tab → Delete my account).')}</li>
      </ul>
    </div>
  );
}

function Privacy() {
  return (
    <div className="legal-body">
      <h2>{t('Privacy & photos')}</h2>
      <div className="promise">
        <b>{t('Our promise about your photos')}</b>
        <ul>
          <li>{t('Only the people in your group can see them.')}</li>
          <li>{t('We never sell them, never use them for ads, and never use them to train AI.')}</li>
          <li>{t('We never post them anywhere or share them with anyone outside your group.')}</li>
          <li>{t('Delete a photo, a to-do or your account, and its photos are deleted.')}</li>
        </ul>
      </div>
      <h3>{t('What we keep')}</h3>
      <ul>
        <li><b>{t('Account:')}</b> {t("your name, email, and a login (the password is stored scrambled by Google Firebase; we can't see it).")}</li>
        <li><b>{t('Group:')}</b> {t('its name, rules, members and invite code.')}</li>
        <li><b>{t('To-dos:')}</b> {t('titles, deadlines, check results and reasons.')}</li>
        <li><b>{t('Photos:')}</b> {t('made smaller on your phone (about 1000 pixels) before upload. Only photos: solid-arity does not take videos.')}</li>
        <li><b>{t('Reports:')}</b> {t('if someone reports a photo, which photo and why.')}</li>
      </ul>
      <h3>{t("What we don't do")}</h3>
      <ul>
        <li>{t('No ads, no tracking, no analytics, no selling data.')}</li>
        <li>{t("We don't read your contacts, location or camera roll. You pick each photo yourself.")}</li>
      </ul>
      <h3>{t('Where it is stored')}</h3>
      <p>{t("Everything is stored in Google Firebase (Firestore), protected by security rules so that only your group can read your group's data.")}</p>
      <h3>{t('How long')}</h3>
      <ul>
        <li>{t('Until you delete it. You can delete a to-do in its first 10 minutes, and remove photos before you send them.')}</li>
        <li><b>{t('Delete my account')}</b> {t('(Me tab) removes your login, profile, to-dos and photos right away.')}</li>
      </ul>
      <h3>{t('Questions or a problem?')}</h3>
      <p>{tn('Use {report} in the app, or tell the person who invited you to the group.', { report: <b>{t('Report photo')}</b> })}</p>
    </div>
  );
}

/** Small link that opens the sheet. */
export function LegalLinks({ className = '' }: { className?: string }) {
  const [open, setOpen] = useState<Which | null>(null);
  return (
    <>
      <p className={`legal-links ${className}`}>
        <button className="link small" type="button" onClick={() => setOpen('terms')}>{t('Terms of Use')}</button>
        <span className="muted"> · </span>
        <button className="link small" type="button" onClick={() => setOpen('privacy')}>{t('Privacy & photos')}</button>
      </p>
      {open && <LegalSheet start={open} onClose={() => setOpen(null)} />}
    </>
  );
}
