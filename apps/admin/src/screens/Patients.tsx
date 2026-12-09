import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '@paincheck/shared/api/http';
import { MAX_BED_LENGTH, MAX_DESCRIPTION_LENGTH, MAX_DISPLAY_ID_LENGTH, parseBed, parseDescription, parseDisplayId } from '@paincheck/shared/domain/patient';
import type { Patient } from '@paincheck/shared/domain/types';
import { fill } from '@paincheck/shared/i18n/core';
import { Header, styles } from '../components/Header';
import { useLang } from '../i18n/LangContext';
import { useAdminApi, useSession } from '../session/Session';

type Load = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; patients: Patient[] };

/** The management app's only screen: the list of patients, with add and delete. */
export function Patients() {
  const { t } = useLang();
  const api = useAdminApi();
  const { signOut } = useSession();
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const p = t.patients;

  useEffect(() => {
    let alive = true;
    api.listPatients().then(
      (patients) => alive && setLoad({ status: 'ready', patients }),
      () => alive && setLoad({ status: 'failed' }),
    );
    return () => { alive = false; };
  }, [api, attempt]);

  const update = (fn: (list: Patient[]) => Patient[]) => setLoad((l) => (l.status === 'ready' ? { status: 'ready', patients: fn(l.patients) } : l));
  // Numbers in displayIds sort as numbers: "Bed 2" before "Bed 10".
  const byDisplayId = (a: Patient, b: Patient) => a.displayId.localeCompare(b.displayId, t.locale, { numeric: true, sensitivity: 'base' });

  return (
    <div style={styles.screen}>
      <Header title={p.title} actions={<button type="button" onClick={signOut} style={styles.secondary}>{p.signOut}</button>} />
      <div style={styles.body}>
        {notice && <p role="status" style={{ margin: 0, padding: '10px 12px', borderRadius: 10, background: '#dcfce7', color: '#14532d', fontSize: 15, fontWeight: 600 }}>{notice}</p>}

        {adding ? (
          <AddForm
            onAdded={(patient) => {
              update((list) => [...list, patient]);
              setAdding(false);
              setNotice(fill(p.added, { id: patient.displayId }));
            }}
            onCancel={() => setAdding(false)}
          />
        ) : (
          <button type="button" onClick={() => { setAdding(true); setNotice(null); }} style={{ ...styles.primary, alignSelf: 'flex-start' }}>{p.add}</button>
        )}

        {load.status === 'loading' && <p style={styles.hint}>{p.loading}</p>}
        {load.status === 'failed' && (
          <div role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <p style={styles.error}>{p.failed}</p>
            <button type="button" onClick={() => { setLoad({ status: 'loading' }); setAttempt((n) => n + 1); }} style={styles.secondary}>{p.retry}</button>
          </div>
        )}
        {load.status === 'ready' && load.patients.length === 0 && <p style={styles.hint}>{p.empty}</p>}
        {load.status === 'ready' && load.patients.length > 0 && (
          <ul aria-label={p.title} style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[...load.patients].sort(byDisplayId).map((patient) => (
              <PatientRow key={patient.id} patient={patient} onDeleted={() => {
                update((list) => list.filter((x) => x.id !== patient.id));
                setNotice(fill(p.deleted, { id: patient.displayId }));
              }} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function AddForm({ onAdded, onCancel }: { onAdded: (p: Patient) => void; onCancel: () => void }) {
  const { t } = useLang();
  const api = useAdminApi();
  const [displayId, setDisplayId] = useState('');
  const [bed, setBed] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<'invalidDisplayId' | 'invalidBed' | 'invalidDescription' | 'duplicate' | 'addFailed' | null>(null);
  const p = t.patients;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const id = parseDisplayId(displayId);
    if (!id) return setProblem('invalidDisplayId');
    const bedValue = parseBed(bed);
    if (bedValue === null) return setProblem('invalidBed');
    const desc = parseDescription(description);
    if (desc === null) return setProblem('invalidDescription');
    setBusy(true);
    setProblem(null);
    try {
      return onAdded(await api.addPatient({ displayId: id, ...(bedValue ? { bed: bedValue } : {}), ...(desc ? { description: desc } : {}) }));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return; // signed out
      setProblem(err instanceof ApiError && err.status === 409 ? 'duplicate' : err instanceof ApiError && err.status === 400 ? 'invalidDisplayId' : 'addFailed');
    }
    setBusy(false);
  };

  const max = { max: problem === 'invalidDescription' ? MAX_DESCRIPTION_LENGTH : problem === 'invalidBed' ? MAX_BED_LENGTH : MAX_DISPLAY_ID_LENGTH };
  return (
    <form onSubmit={submit} noValidate aria-label={p.add} style={{ ...styles.card, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <label htmlFor="display-id" style={{ fontSize: 15, fontWeight: 600 }}>{p.displayId}</label>
        <input id="display-id" value={displayId} onChange={(e) => setDisplayId(e.target.value)} maxLength={MAX_DISPLAY_ID_LENGTH} autoComplete="off" autoFocus
          aria-invalid={problem === 'invalidDisplayId' || problem === 'duplicate'} aria-describedby="display-id-hint" style={styles.input} />
        <p id="display-id-hint" style={styles.hint}>{fill(p.displayIdHint, { max: MAX_DISPLAY_ID_LENGTH })}</p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <label htmlFor="bed" style={{ fontSize: 15, fontWeight: 600 }}>{p.bed}</label>
        <input id="bed" value={bed} onChange={(e) => setBed(e.target.value)} maxLength={MAX_BED_LENGTH} autoComplete="off"
          aria-invalid={problem === 'invalidBed'} aria-describedby="bed-hint" style={{ ...styles.input, maxWidth: 200 }} />
        <p id="bed-hint" style={styles.hint}>{p.bedHint}</p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <label htmlFor="description" style={{ fontSize: 15, fontWeight: 600 }}>{p.description}</label>
        <input id="description" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={MAX_DESCRIPTION_LENGTH} autoComplete="off"
          aria-invalid={problem === 'invalidDescription'} aria-describedby="description-hint" style={styles.input} />
        <p id="description-hint" style={styles.hint}>{fill(p.descriptionHint, { max: MAX_DESCRIPTION_LENGTH })}</p>
      </div>
      {problem && <p role="alert" style={styles.error}>{fill(p[problem], max)}</p>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="submit" disabled={busy} style={styles.primary}>{busy ? p.saving : p.save}</button>
        <button type="button" onClick={onCancel} style={{ ...styles.secondary, height: 48 }}>{p.cancel}</button>
      </div>
    </form>
  );
}

/** One patient. Delete asks for confirmation in place, since it removes all their data. */
function PatientRow({ patient, onDeleted }: { patient: Patient; onDeleted: () => void }) {
  const { t } = useLang();
  const api = useAdminApi();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const p = t.patients;
  const titleId = `delete-${patient.id}`;

  const remove = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await api.deletePatient(patient.id);
      return onDeleted();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return; // signed out
      // Already gone (e.g. deleted elsewhere): the outcome the admin wanted.
      if (err instanceof ApiError && err.status === 404) return onDeleted();
      setFailed(true);
    }
    setBusy(false);
  };

  return (
    <li style={{ ...styles.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span style={{ fontSize: 16, fontWeight: 600 }}>{patient.displayId}</span>
            {patient.bed && <span style={{ fontSize: 13, color: '#525252' }}>{fill(p.bedLine, { b: patient.bed })}</span>}
          </span>
          {patient.description && <span style={{ fontSize: 14, color: '#404040' }}>{patient.description}</span>}
          {patient.linkedAt && <span style={{ fontSize: 13, color: '#525252' }}>{p.phoneLinked}</span>}
        </span>
        {!confirming && (
          <button type="button" onClick={() => setConfirming(true)} aria-label={fill(p.deleteAria, { id: patient.displayId })}
            style={{ ...styles.secondary, color: '#b91c1c', flex: 'none' }}>{p.delete}</button>
        )}
      </div>
      {confirming && (
        <div role="alertdialog" aria-labelledby={titleId} style={{ borderTop: '1px solid #fecaca', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <strong id={titleId} style={{ fontSize: 15 }}>{fill(p.confirmTitle, { id: patient.displayId })}</strong>
          <p style={styles.hint}>{p.confirmText}</p>
          {failed && <p role="alert" style={styles.error}>{p.deleteFailed}</p>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={remove} disabled={busy} style={{ ...styles.primary, height: 40, fontSize: 14, background: '#b91c1c' }}>{busy ? p.deleting : p.confirmDelete}</button>
            <button type="button" onClick={() => setConfirming(false)} disabled={busy} autoFocus style={styles.secondary}>{p.cancel}</button>
          </div>
        </div>
      )}
    </li>
  );
}
