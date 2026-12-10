import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { painColors } from '@paincheck/shared/domain/painScale';
import type { PatientOverview } from '@paincheck/shared/domain/types';
import { averageResponseMin, sortWard, wardRow, type WardRow } from '@paincheck/shared/domain/ward';
import { fill } from '@paincheck/shared/i18n/core';
import { Header, styles } from '../components/Header';
import { useLang } from '../i18n/LangContext';
import { doseShort } from '../i18n/doses';
import type { Strings } from '../i18n/strings';
import { useSession, useStaffApi } from '../session/Session';

/** How often the list reloads while open. */
export const REFRESH_MS = 30_000;

type Load = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; patients: PatientOverview[]; at: number };
type Filter = 'all' | 'attention' | 'above';

const STATUS_COLOR = { attention: '#b91c1c', medicated: '#92400e', comfortable: '#15803d', noReadings: '#525252' } as const;

/** The ward at a glance: who needs attention, latest pain and last medication for each patient. Updates by itself. */
export function Patients() {
  const { t } = useLang();
  const api = useStaffApi();
  const { signOut } = useSession();
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [filter, setFilter] = useState<Filter>('all');
  const p = t.patients;
  const w = t.ward;

  useEffect(() => {
    let alive = true;
    const fetchList = () => api.listPatients().then(
      (patients) => alive && setLoad({ status: 'ready', patients, at: Date.now() }),
      // A failed refresh keeps what is on screen; only a first load shows the error.
      () => alive && setLoad((l) => (l.status === 'ready' ? l : { status: 'failed' })),
    );
    void fetchList();
    const timer = window.setInterval(fetchList, REFRESH_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') void fetchList(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [api, attempt]);

  const retry = () => {
    setLoad({ status: 'loading' });
    setAttempt((n) => n + 1);
  };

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
        {load.status === 'ready' && load.patients.length > 0 && <Ward patients={load.patients} now={load.at} filter={filter} onFilter={setFilter} t={t} w={w} />}
      </div>
    </div>
  );
}

function Ward({ patients, now, filter, onFilter, t, w }: { patients: PatientOverview[]; now: number; filter: Filter; onFilter: (f: Filter) => void; t: Strings; w: Strings['ward'] }) {
  const rows = sortWard(patients.map((p) => wardRow(p, now)), t.locale);
  const attention = rows.filter((r) => r.status === 'attention');
  const above = rows.filter((r) => (r.patient.latestReading?.level ?? 0) > 3);
  const shown = filter === 'attention' ? attention : filter === 'above' ? above : rows;
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const avg = averageResponseMin(patients, midnight);

  const chips: { key: Filter; label: string; count: number }[] = [
    { key: 'all', label: w.all, count: rows.length },
    { key: 'attention', label: w.attention, count: attention.length },
    { key: 'above', label: w.above, count: above.length },
  ];

  return (
    <>
      {attention.length > 0 && (
        <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', borderRadius: 12, background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c' }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}><path d="M12 9v4" /><path d="M12 17h.01" /><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /></svg>
          <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 15, fontWeight: 600 }}>{attention.length === 1 ? w.banner1 : fill(w.banner, { n: attention.length })}</span>
            <span style={{ fontSize: 13, color: '#7f1d1d' }}>{fill(w.avgResponse, { m: avg != null ? `${avg} min` : '—' })}</span>
          </span>
        </div>
      )}

      <div role="group" aria-label={w.filterLabel} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {chips.map((c) => {
          const on = c.key === filter;
          const alert = c.key === 'attention' && c.count > 0 && !on;
          return (
            <button key={c.key} type="button" aria-pressed={on} onClick={() => onFilter(c.key)}
              style={{ height: 40, padding: '0 12px', borderRadius: 9999, border: `1px solid ${on ? '#171717' : '#e5e5e5'}`, background: on ? '#171717' : '#fff', color: on ? '#fafafa' : '#0a0a0a', fontSize: 14, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
              {c.label}
              <span style={{ fontSize: 12, fontWeight: 600, padding: '1px 7px', borderRadius: 9999, background: on ? '#404040' : alert ? '#fee2e2' : '#e5e5e5', color: on ? '#fafafa' : alert ? '#b91c1c' : '#404040' }}>{c.count}</span>
            </button>
          );
        })}
      </div>

      {shown.length === 0 ? (
        <p style={{ margin: 0, padding: '24px 0', textAlign: 'center', fontSize: 15, color: '#525252' }}>{w.noMatch}</p>
      ) : (
        <ul aria-label={t.patients.title} style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {shown.map((row) => <Card key={row.patient.id} row={row} now={now} t={t} w={w} />)}
        </ul>
      )}
    </>
  );
}

function Card({ row, now, t, w }: { row: WardRow; now: number; t: Strings; w: Strings['ward'] }) {
  const { patient, status } = row;
  const latest = patient.latestReading;
  const badge = latest ? painColors(latest.level) : { bg: '#e5e5e5', fg: '#525252' };
  const hhmm = (ms: number) => new Date(ms).toLocaleTimeString(t.locale, { hour: '2-digit', minute: '2-digit', hour12: false });
  const ago = (ms: number) => {
    const m = Math.max(0, Math.round((now - ms) / 60_000));
    return m < 60 ? fill(w.minAgo, { m }) : m < 48 * 60 ? fill(w.hAgo, { h: Math.floor(m / 60) }) : new Date(ms).toLocaleDateString(t.locale, { day: 'numeric', month: 'short' });
  };

  const [title, sub] =
    status === 'attention' ? [w.attnTitle, fill(w.attnSub, { m: row.waitingMin ?? 0 })]
    : status === 'medicated' ? [w.medTitle, fill(w.medSub, { m: row.responseMin ?? 0, p: latest?.level ?? '' })]
    : status === 'comfortable' ? [w.okTitle, w.okSub]
    : [patient.linkedAt ? w.noReadings : t.history.notLinked, ''];
  const dose = patient.lastDose;
  const doseText = dose ? `${doseShort(dose, t)} ${fill(w.at, { t: hhmm(dose.at) })}` : w.noMed;
  const bedAria = patient.bed ? fill(w.bedAria, { b: patient.bed }) : '';
  const statusText = sub ? `${title} · ${sub}` : title;
  const aria = latest
    ? fill(w.aria, { name: patient.displayId, bed: bedAria, p: latest.level, status: statusText })
    : fill(w.ariaNone, { name: patient.displayId, bed: bedAria, status: statusText });

  return (
    <li>
      <Link to={`/patients/${patient.id}`} aria-label={aria}
        style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 12px 12px 14px', borderRadius: 12, background: '#fff', border: `1px solid ${status === 'attention' ? '#fecaca' : '#e5e5e5'}`, textDecoration: 'none', color: '#0a0a0a' }}>
        <span aria-hidden="true" style={{ flex: 'none', width: 40, height: 40, borderRadius: 10, background: badge.bg, color: badge.fg, fontSize: 18, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
          {latest ? latest.level : '–'}
        </span>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontSize: 16, fontWeight: 600 }}>{patient.displayId}</span>
            {patient.bed && <span style={{ fontSize: 13, color: '#525252', whiteSpace: 'nowrap' }}>{fill(w.bed, { b: patient.bed })}</span>}
          </span>
          <span style={{ fontSize: 13, fontWeight: 600, color: STATUS_COLOR[status] }}>
            {sub ? `${title} · ${sub}` : title}
          </span>
          {latest && <span style={{ fontSize: 13, color: '#525252' }}>{ago(latest.at)} · {doseText}</span>}
        </span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#737373" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}><path d="m9 18 6-6-6-6" /></svg>
      </Link>
    </li>
  );
}
