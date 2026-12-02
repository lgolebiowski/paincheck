import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { fill } from '@paincheck/shared/i18n/core';
import type { Patient } from '@paincheck/shared/domain/types';
import { Header, styles } from '../components/Header';
import { useLang } from '../i18n/LangContext';
import { useSession, useStaffApi } from '../session/Session';

type Load = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; patients: Patient[] };

/** Label of the patient just added on the previous screen (passed as navigation state), if any. */
function addedLabel(state: unknown): string | null {
  return typeof state === 'object' && state !== null && 'added' in state && typeof state.added === 'string' ? state.added : null;
}

export function Patients() {
  const { t } = useLang();
  const api = useStaffApi();
  const { signOut } = useSession();
  const added = addedLabel(useLocation().state);
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const p = t.patients;

  useEffect(() => {
    let alive = true;
    api.listPatients().then(
      (patients) => alive && setLoad({ status: 'ready', patients }),
      () => alive && setLoad({ status: 'failed' }),
    );
    return () => { alive = false; };
  }, [api, attempt]);

  const retry = () => {
    setLoad({ status: 'loading' });
    setAttempt((n) => n + 1);
  };

  // Bed numbers sort as numbers: "Bed 2" before "Bed 10".
  const byLabel = (a: Patient, b: Patient) => a.label.localeCompare(b.label, t.locale, { numeric: true, sensitivity: 'base' });
  const when = (ms: number) => new Date(ms).toLocaleString(t.locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

  return (
    <div style={styles.screen}>
      <Header title={p.title} actions={<button type="button" onClick={signOut} style={styles.secondary}>{p.signOut}</button>} />
      <div style={styles.body}>
        {added && <p role="status" style={{ margin: 0, padding: '10px 12px', borderRadius: 10, background: '#dcfce7', color: '#14532d', fontSize: 15, fontWeight: 600 }}>{fill(p.added, { label: added })}</p>}
        <Link to="/patients/new" style={styles.primary}>{p.add}</Link>

        {load.status === 'loading' && <p style={styles.hint}>{p.loading}</p>}
        {load.status === 'failed' && (
          <div role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <p style={styles.error}>{p.failed}</p>
            <button type="button" onClick={retry} style={styles.secondary}>{p.retry}</button>
          </div>
        )}
        {load.status === 'ready' && load.patients.length === 0 && <p style={styles.hint}>{p.empty}</p>}
        {load.status === 'ready' && load.patients.length > 0 && (
          <ul aria-label={p.title} style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[...load.patients].sort(byLabel).map((patient) => (
              <li key={patient.id} style={{ ...styles.card, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 16, fontWeight: 600 }}>{patient.label}</span>
                <span style={{ fontSize: 13, color: '#525252' }}>{fill(p.addedAt, { when: when(patient.createdAt) })}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
