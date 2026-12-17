import { useRef, useState } from 'react';
import {
  addPhoto, decide, deleteTodo, Group, Photo, removePhoto, reportPhoto, submitProof,
} from '../data';
import { useHiddenPhotos, usePhotos } from '../hooks';
import {
  canDecide, canDelete, canSubmit, currentRound, nextDeadline, outcome, parseDayKey, Todo,
} from '../logic/rules';
import { shrinkPhoto } from '../photo';
import { Avatar, Chip, errText, Icon, nameOf, timeLeft } from '../ui';

interface Props {
  g: Group;
  t: Todo;
  me: string;
  now: number;
  onClose: () => void;
}

export function TodoSheet({ g, t, me, now, onClose }: Props) {
  const photos = usePhotos(g.id, t.id);
  const { hidden, hide } = useHiddenPhotos();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [reason, setReason] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [big, setBig] = useState<Photo | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const isOwner = t.ownerId === me;
  const o = outcome(t, now);
  const round = currentRound(t);
  const editable = isOwner && canSubmit(t, now);
  const newPhotos = (photos ?? []).filter((p) => p.round === round);
  const nd = nextDeadline(t, now);

  async function run(label: string, fn: () => Promise<unknown>) {
    setBusy(label);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy('');
    }
  }

  // First photo ever: a short reminder of what happens to photos, agreed once per device.
  const [notice, setNotice] = useState(false);
  function pickPhotos() {
    if (localStorage.getItem('due.photoNotice') === '1') fileRef.current?.click();
    else setNotice(true);
  }
  function agreePhotos() {
    localStorage.setItem('due.photoNotice', '1');
    setNotice(false);
    fileRef.current?.click();
  }

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    await run('Adding photos…', async () => {
      for (const f of Array.from(files)) {
        const data = await shrinkPhoto(f);
        await addPhoto(g.id, t.id, me, data, round);
      }
    });
    if (fileRef.current) fileRef.current.value = '';
  }

  async function onReport(p: Photo) {
    const why = window.prompt('Report this photo as inappropriate. What is wrong? (optional)');
    if (why === null) return;
    await run('Reporting…', () => reportPhoto(g.id, t.id, p, me, why));
    hide(p.id);
    setBig(null);
    window.alert('Thanks. The report was sent, and this photo is now hidden for you.');
  }

  const rounds: (1 | 2)[] = t.round === 2 || t.status === 'rejected' ? [1, 2] : [1];

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t.title}>
        <div className="sheet-head">
          <Avatar name={nameOf(g, t.ownerId)} size={32} />
          <div className="grow">
            <div className="strong">{nameOf(g, t.ownerId)}</div>
            <div className="muted small">
              {t.kind === 'daily' ? 'Daily' : 'Long-term'} ·{' '}
              {parseDayKey(t.day).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · checked by{' '}
              {nameOf(g, t.verifierId)}
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </div>

        <h2 className="sheet-title">{t.title}</h2>
        <div className="sheet-status">
          <Chip t={t} now={now} />
          {nd && (
            <span className="muted small">
              {o === 'open' && `Proof due in ${timeLeft(nd, now)}`}
              {o === 'waiting' && `Auto-approves in ${timeLeft(nd, now)}`}
              {o === 'can_resubmit' && `Resubmit within ${timeLeft(nd, now)}`}
            </span>
          )}
        </div>
        {t.reason && (t.status === 'rejected' || t.round === 2) && (
          <p className="reason">“{t.reason}” — {nameOf(g, t.verifierId)}</p>
        )}

        {photos === null && <p className="muted">Loading photos…</p>}
        {rounds.map((r) => {
          const list = (photos ?? []).filter((p) => p.round === r && !hidden.has(p.id));
          if (photos && list.length === 0 && !(editable && r === round)) return null;
          return (
            <div key={r}>
              {rounds.length > 1 && <div className="section-label">{r === 1 ? 'First proof' : 'Resubmitted proof'}</div>}
              <div className="photo-grid">
                {list.map((p) => (
                  <div className="photo" key={p.id}>
                    <img src={p.data} alt="Proof" onClick={() => setBig(p)} />
                    {editable && r === round && (
                      <button className="photo-x" aria-label="Remove photo" onClick={() => run('Removing…', () => removePhoto(g.id, t.id, p.id))}>
                        <Icon name="x" size={16} />
                      </button>
                    )}
                  </div>
                ))}
                {editable && r === round && (
                  <button className="photo add" onClick={pickPhotos} disabled={!!busy}>
                    <Icon name="camera" size={28} />
                    <span>Add photos</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => onFiles(e.target.files)} />

        {notice && (
          <div className="card photo-notice">
            <h3>Before your first photo</h3>
            <ul>
              <li>Only your group can see your photos.</li>
              <li>We never sell them or use them for ads or AI.</li>
              <li>Photos only, no videos. They're made smaller before upload.</li>
              <li>Don't include other people without their permission.</li>
            </ul>
            <div className="two">
              <button className="btn" onClick={() => setNotice(false)}>Not now</button>
              <button className="btn primary" onClick={agreePhotos}>OK, choose photos</button>
            </div>
          </div>
        )}
        {error && <p className="error">{error}</p>}
        {busy && <p className="muted">{busy}</p>}

        {editable && (
          <button
            className="btn primary block"
            disabled={!!busy || newPhotos.length === 0}
            onClick={() => run('Sending…', () => submitProof(g.id, t, newPhotos.length))}
          >
            {newPhotos.length === 0 ? 'Add at least one photo' : `Send ${newPhotos.length} photo${newPhotos.length > 1 ? 's' : ''} as proof`}
          </button>
        )}
        {editable && o === 'can_resubmit' && <p className="muted small center">This is your only resubmit.</p>}

        {canDecide(t, me, now) && !rejecting && (
          <div className="two">
            <button className="btn" disabled={!!busy} onClick={() => setRejecting(true)}>Reject</button>
            <button className="btn primary" disabled={!!busy} onClick={() => run('Approving…', () => decide(g.id, t.id, true, ''))}>
              Approve
            </button>
          </div>
        )}
        {canDecide(t, me, now) && rejecting && (
          <div className="stack">
            <textarea
              placeholder={t.round === 1 ? 'Why? (optional) — they get one resubmit within 6h' : 'Why? (optional) — this is final'}
              value={reason}
              maxLength={300}
              onChange={(e) => setReason(e.target.value)}
            />
            <div className="two">
              <button className="btn" onClick={() => setRejecting(false)}>Cancel</button>
              <button className="btn danger" disabled={!!busy} onClick={() => run('Rejecting…', () => decide(g.id, t.id, false, reason))}>
                Reject
              </button>
            </div>
          </div>
        )}

        {canDelete(t, me, now) && (
          <button
            className="link danger center-block"
            onClick={() => window.confirm('Delete this to-do? (Possible only in the first 10 minutes.)') && run('Deleting…', async () => { await deleteTodo(g.id, t.id); onClose(); })}
          >
            Delete to-do
          </button>
        )}
      </div>

      {big && (
        <div className="viewer" onClick={(e) => { e.stopPropagation(); setBig(null); }}>
          <img src={big.data} alt="Proof, full size" />
          <div className="viewer-bar" onClick={(e) => e.stopPropagation()}>
            {big.ownerId !== me && (
              <button className="link light" onClick={() => onReport(big)}><Icon name="flag" size={18} /> Report photo</button>
            )}
            <button className="link light" onClick={() => setBig(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
