import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '@paincheck/shared/api/http';
import { MAX_LABEL_LENGTH, parsePatientLabel } from '@paincheck/shared/domain/patient';
import { fill } from '@paincheck/shared/i18n/core';
import { Header, styles } from '../components/Header';
import { useLang } from '../i18n/LangContext';
import { useStaffApi } from '../session/Session';

export function AddPatient() {
  const { t } = useLang();
  const api = useStaffApi();
  const navigate = useNavigate();
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<'invalid' | 'failed' | null>(null);
  const a = t.add;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = parsePatientLabel(label);
    if (!clean) return setProblem('invalid');
    setBusy(true);
    setProblem(null);
    try {
      const created = await api.addPatient(clean);
      // Straight to the new patient's code, so staff can link the phone now. Back from there goes to the list.
      navigate(`/patients/${created.patient.id}/invite`, { replace: true, state: created });
    } catch (err) {
      // 401: the session has signed out and this screen is gone.
      if (err instanceof ApiError && err.status === 401) return;
      setProblem(err instanceof ApiError && err.status === 400 ? 'invalid' : 'failed');
      setBusy(false);
    }
  };

  return (
    <div style={styles.screen}>
      <Header title={a.title} back={{ to: '/', label: a.back }} />
      <form onSubmit={submit} noValidate style={styles.body}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label htmlFor="patient-label" style={{ fontSize: 15, fontWeight: 600 }}>{a.label}</label>
          <input id="patient-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={MAX_LABEL_LENGTH} autoComplete="off"
            aria-invalid={problem === 'invalid'} aria-describedby={problem ? 'patient-label-hint patient-label-error' : 'patient-label-hint'} style={styles.input} />
          <p id="patient-label-hint" style={styles.hint}>{fill(a.hint, { max: MAX_LABEL_LENGTH })}</p>
          {problem && <p id="patient-label-error" role="alert" style={styles.error}>{fill(a[problem], { max: MAX_LABEL_LENGTH })}</p>}
        </div>
        <button type="submit" disabled={busy} style={styles.primary}>{busy ? a.busy : a.submit}</button>
      </form>
    </div>
  );
}
