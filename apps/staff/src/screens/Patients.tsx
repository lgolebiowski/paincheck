import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fill } from '@paincheck/shared/i18n/core';
import type { Patient } from '@paincheck/shared/domain/types';
import { Header, styles } from '../components/Header';
import { useLang } from '../i18n/LangContext';
import { useSession, useStaffApi } from '../session/Session';

type Load = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; patients: Patient[] };

export function Patients() {
  const { t } = useLang();
  const api = useStaffApi();
  const { signOut } = useSession();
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

  // Numbers in displayIds sort as numbers: "Bed 2" before "Bed 10".
  const byLabel = (a: Patient, b: Patient) => a.displayId.localeCompare(b.displayId, t.locale, { numeric: true, sensitivity: 'base' });
  const when = (ms: number) => new Date(ms).toLocaleString(t.locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

  return (
    <div style={styles.screen}>
      <Header title={p.title} actions={<button type="button" onClick={signOut} style={styles.secondary}>{p.signOut}</button>} />
      <div style={styles.body}>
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
              <li key={patient.id} style={{ ...styles.card, padding: 0, display: 'flex', alignItems: 'center' }}>
                <Link to={`/patients/${patient.id}`} aria-label={fill(t.history.open, { label: patient.displayId })}
                  style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 12, padding: '12px 12px 12px 14px', color: '#0a0a0a', textDecoration: 'none' }}>
                  <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span style={{ fontSize: 16, fontWeight: 600 }}>{patient.displayId}</span>
                    {patient.description && <span style={{ fontSize: 14, color: '#404040' }}>{patient.description}</span>}
                    <span style={{ fontSize: 13, color: '#525252' }}>{patient.linkedAt ? fill(t.history.linked, { when: when(patient.linkedAt) }) : t.history.notLinked}</span>
                  </span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#737373" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}><path d="m9 18 6-6-6-6" /></svg>
                </Link>
                {/* Once the patient's phone has joined, staff can't link another one. */}
                {!patient.linkedAt && (
                  <Link to={`/patients/${patient.id}/invite`} state={{ patient }} aria-label={fill(p.linkAria, { label: patient.displayId })}
                    style={{ ...styles.secondary, display: 'inline-flex', alignItems: 'center', textDecoration: 'none', flex: 'none', marginRight: 12 }}>{p.link}</Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
