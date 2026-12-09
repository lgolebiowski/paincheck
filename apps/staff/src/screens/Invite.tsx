import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ApiError } from '@paincheck/shared/api/http';
import { formatInviteCode, joinPath } from '@paincheck/shared/domain/invite';
import { fill } from '@paincheck/shared/i18n/core';
import type { Invite as InviteCode, Patient } from '@paincheck/shared/domain/types';
import type { PatientInvite } from '../api/client';
import { Header, styles } from '../components/Header';
import { QrCode } from '../components/QrCode';
import { usePatientAppUrl } from '../config';
import { useLang } from '../i18n/LangContext';
import { useStaffApi } from '../session/Session';

/** What the previous screen passed along: the patient, and (straight after adding them) their first code. */
function fromState(state: unknown): { patient?: Patient; invite?: InviteCode } {
  if (typeof state !== 'object' || state === null) return {};
  const s = state as Partial<PatientInvite>;
  return { patient: s.patient, invite: s.invite };
}

/**
 * Shows a patient's invite code as a QR code, a link and a typed code. Codes are never fetched back from the server,
 * so this screen only shows a code it was handed or has just created.
 */
export function Invite() {
  const { t } = useLang();
  const api = useStaffApi();
  const { id = '' } = useParams();
  const passed = fromState(useLocation().state);
  const [shown, setShown] = useState<{ patient?: Patient; invite?: InviteCode }>(passed);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<'failed' | 'gone' | null>(null);
  const v = t.invite;
  const appUrl = usePatientAppUrl();

  const create = async () => {
    setBusy(true);
    setProblem(null);
    try {
      setShown(await api.invitePatient(id));
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return; // signed out
      setProblem(e instanceof ApiError && e.status === 404 ? 'gone' : 'failed');
    }
    setBusy(false);
  };

  const invite = shown.invite?.patientId === id ? shown.invite : undefined;
  const url = invite ? appUrl + joinPath(invite.code) : '';
  const until = invite ? new Date(invite.expiresAt).toLocaleString(t.locale, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) : '';

  return (
    <div style={styles.screen}>
      <Header title={shown.patient ? `${v.title} · ${shown.patient.displayId}` : v.title} back={{ to: '/', label: t.patients.back }} />
      <div style={styles.body}>
        {invite ? (
          <>
            <p style={styles.hint}>{v.scan}</p>
            <div style={{ ...styles.card, alignSelf: 'center', padding: 8 }}><QrCode value={url} label={v.qrLabel} /></div>
            <p style={styles.hint}>{v.orType}</p>
            <p aria-label={invite.code.split('').join(' ')} style={{ margin: 0, textAlign: 'center', fontSize: 32, fontWeight: 700, letterSpacing: '0.08em', fontVariantNumeric: 'tabular-nums' }}>{formatInviteCode(invite.code)}</p>
            <p style={{ ...styles.hint, textAlign: 'center' }}>{fill(v.validUntil, { when: until })}</p>
            <p style={{ ...styles.hint, fontSize: 13, wordBreak: 'break-all' }}>{v.linkLabel}: <a href={url}>{url}</a></p>
          </>
        ) : (
          <p style={styles.hint}>{v.noCode}</p>
        )}
        {problem && <p role="alert" style={styles.error}>{v[problem]}</p>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={create} disabled={busy} style={invite ? styles.secondary : styles.primary}>{busy ? v.creating : invite ? v.again : v.create}</button>
          {invite && <Link to="/" style={styles.primary}>{v.done}</Link>}
        </div>
      </div>
    </div>
  );
}
