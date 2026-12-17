import { useState } from 'react';
import { TERMS_VERSION } from '../logic/signup';

type Which = 'terms' | 'privacy';

/** Terms of Use and Privacy Policy, in plain words. Opens as a sheet over any screen. */
export function LegalSheet({ start = 'terms', onClose }: { start?: Which; onClose: () => void }) {
  const [which, setWhich] = useState<Which>(start);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet legal" role="dialog" aria-modal="true" aria-label="Terms and privacy" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div className="seg grow">
            <button className={which === 'terms' ? 'on' : ''} onClick={() => setWhich('terms')}>Terms of Use</button>
            <button className={which === 'privacy' ? 'on' : ''} onClick={() => setWhich('privacy')}>Privacy &amp; photos</button>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {which === 'terms' ? <Terms /> : <Privacy />}
        <p className="muted small">Version {TERMS_VERSION}. If these change, we will ask you to agree again.</p>
      </div>
    </div>
  );
}

function Terms() {
  return (
    <div className="legal-body">
      <h2>Terms of Use</h2>
      <p>Due is a small, free app for 2 or more friends to keep each other accountable. By making an account you agree to these terms.</p>
      <h3>Your account</h3>
      <ul>
        <li>Use your real email. You must confirm it before you can use Due.</li>
        <li>One account per person. Keep your password to yourself.</li>
        <li>You must be 14 or older, or have a parent's or guardian's permission.</li>
      </ul>
      <h3>Photos you upload</h3>
      <ul>
        <li>Only upload photos you took or have the right to share.</li>
        <li>Don't upload photos of other people without their permission, and never of anyone's private moments.</li>
        <li>No nudity, violence, hate, or anything illegal. Use <b>Report photo</b> if you see something wrong.</li>
        <li>You keep all rights to your photos. You only let Due store them and show them to your group so they can check your proof.</li>
      </ul>
      <h3>Penalties</h3>
      <ul>
        <li>Your group agrees on its own penalty. Due only keeps the record of who owes what.</li>
        <li>Due never handles money. Paying is between you and your friends.</li>
      </ul>
      <h3>Other things</h3>
      <ul>
        <li>We may remove photos or accounts that break these rules.</li>
        <li>Due is offered as it is, for free. We try hard to keep it working, but can't promise it never breaks or loses data.</li>
        <li>You can stop using Due and delete your account at any time (Me tab → Delete my account).</li>
      </ul>
    </div>
  );
}

function Privacy() {
  return (
    <div className="legal-body">
      <h2>Privacy &amp; photos</h2>
      <div className="promise">
        <b>Our promise about your photos</b>
        <ul>
          <li>Only the people in your group can see them.</li>
          <li>We never sell them, never use them for ads, and never use them to train AI.</li>
          <li>We never post them anywhere or share them with anyone outside your group.</li>
          <li>Delete a photo, a to-do or your account, and its photos are deleted.</li>
        </ul>
      </div>
      <h3>What we keep</h3>
      <ul>
        <li><b>Account:</b> your name, email, and a login (the password is stored scrambled by Google Firebase; we can't see it).</li>
        <li><b>Group:</b> its name, rules, members and invite code.</li>
        <li><b>To-dos:</b> titles, deadlines, check results and reasons.</li>
        <li><b>Photos:</b> made smaller on your phone (about 1000 pixels) before upload. Only photos: Due does not take videos.</li>
        <li><b>Reports:</b> if someone reports a photo, which photo and why.</li>
      </ul>
      <h3>What we don't do</h3>
      <ul>
        <li>No ads, no tracking, no analytics, no selling data.</li>
        <li>We don't read your contacts, location or camera roll. You pick each photo yourself.</li>
      </ul>
      <h3>Where it is stored</h3>
      <p>Everything is stored in Google Firebase (Firestore), protected by security rules so that only your group can read your group's data.</p>
      <h3>How long</h3>
      <ul>
        <li>Until you delete it. You can delete a to-do in its first 10 minutes, and remove photos before you send them.</li>
        <li><b>Delete my account</b> (Me tab) removes your login, profile, to-dos and photos right away.</li>
      </ul>
      <h3>Questions or a problem?</h3>
      <p>Use <b>Report photo</b> in the app, or tell the person who invited you to the group.</p>
    </div>
  );
}

/** Small link that opens the sheet. */
export function LegalLinks({ className = '' }: { className?: string }) {
  const [open, setOpen] = useState<Which | null>(null);
  return (
    <>
      <p className={`legal-links ${className}`}>
        <button className="link small" type="button" onClick={() => setOpen('terms')}>Terms of Use</button>
        <span className="muted"> · </span>
        <button className="link small" type="button" onClick={() => setOpen('privacy')}>Privacy &amp; photos</button>
      </p>
      {open && <LegalSheet start={open} onClose={() => setOpen(null)} />}
    </>
  );
}
