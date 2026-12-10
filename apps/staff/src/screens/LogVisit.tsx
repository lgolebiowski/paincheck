import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '@paincheck/shared/api/http';
import { DRUG_COLORS, painColors, PAIN_LEVELS } from '@paincheck/shared/domain/painScale';
import type { DoseUnit, DrugCode, Route } from '@paincheck/shared/domain/types';
import {
  DOSE_PRESETS, DOSE_UNITS, DRUG_CODES, MAX_MEDICATION_NAME_LENGTH, MAX_NOTE_LENGTH, parseAmount, parseStaffNumber, ROUTES, type VisitInput,
} from '@paincheck/shared/domain/visit';
import { fill } from '@paincheck/shared/i18n/core';
import { styles } from '../components/Header';
import { useLang } from '../i18n/LangContext';
import { useStaffApi } from '../session/Session';
import { useStaffNumber } from '../session/staffNumber';

type Problem = 'errWho' | 'errGiven' | 'errMed' | 'errOther' | 'errDose' | 'errRoute';

const choice = (on: boolean) => ({
  border: `1px solid ${on ? '#171717' : '#d4d4d4'}`, background: on ? '#171717' : '#fff', color: on ? '#fafafa' : '#0a0a0a',
});

/**
 * "Log visit" bottom sheet: was medication given (which, how much, route), the pain the patient reports, and notes.
 * The visit is stamped with the server's time and this device's staff number. Its id is made once per opened sheet,
 * so pressing Save again after a failure never stores the visit twice.
 */
export function LogVisit({ patientId, onClose, onSaved }: { patientId: string; onClose: () => void; onSaved: (id: string) => void }) {
  const { t } = useLang();
  const api = useStaffApi();
  const v = t.visit;
  const [staffNumber, saveStaffNumber] = useStaffNumber();
  const [editingWho, setEditingWho] = useState(!staffNumber);
  const [who, setWho] = useState(staffNumber ?? '');
  const [given, setGiven] = useState<boolean | null>(null);
  const [drug, setDrug] = useState<DrugCode | null>(null);
  const [otherName, setOtherName] = useState('');
  const [amount, setAmount] = useState('');
  const [unit, setUnit] = useState<DoseUnit>('mg');
  const [route, setRoute] = useState<Route | null>(null);
  const [pain, setPain] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [problems, setProblems] = useState<Problem[]>([]);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [visitId] = useState(() => crypto.randomUUID());
  const dialog = useRef<HTMLDivElement>(null);
  const now = new Date().toLocaleTimeString(t.locale, { hour: '2-digit', minute: '2-digit', hour12: false });

  // Focus moves into the sheet; Escape closes it.
  useEffect(() => {
    dialog.current?.querySelector<HTMLElement>('input, button[aria-pressed]')?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const pickDrug = (code: DrugCode) => {
    setDrug(code);
    if (code === 'O') {
      setAmount(''); setUnit('mg'); setRoute(null);
    } else {
      const p = DOSE_PRESETS[code];
      setAmount(new Intl.NumberFormat(t.locale, { maximumFractionDigits: 3, useGrouping: false }).format(p.amount)); setUnit(p.unit); setRoute(p.route);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const by = parseStaffNumber(editingWho ? who : staffNumber);
    const found: Problem[] = [];
    if (!by) found.push('errWho');
    if (given === null) found.push('errGiven');
    const amt = parseAmount(amount);
    const name = otherName.trim();
    if (given) {
      if (!drug) found.push('errMed');
      else if (drug === 'O' && !name) found.push('errOther');
      if (amt === null) found.push('errDose');
      if (!route) found.push('errRoute');
    }
    setProblems(found);
    if (found.length || !by) return;

    const visit: VisitInput = {
      id: visitId, by,
      ...(given && drug && amt !== null && route ? { medication: { drug, amount: amt, unit, route, ...(drug === 'O' ? { name } : {}) } } : {}),
      ...(pain !== null ? { pain } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    };
    setBusy(true);
    setFailed(false);
    try {
      await api.logVisit(patientId, visit);
      if (by !== staffNumber) saveStaffNumber(by);
      onSaved(visitId);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return; // signed out
      setFailed(true);
      setBusy(false);
    }
  };

  const legend = { fontSize: 15, fontWeight: 600, marginBottom: 10, padding: 0 } as const;
  const fieldset = { border: 0, margin: 0, padding: 0, minWidth: 0 } as const;

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 6, background: 'rgba(0,0,0,0.5)', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
      <button type="button" onClick={onClose} aria-label={v.close} tabIndex={-1} style={{ flex: 1, minHeight: 40, border: 0, background: 'transparent', padding: 0, cursor: 'default' }} />
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="visit-title" style={{ background: '#fff', borderRadius: '16px 16px 0 0', maxHeight: '92%', display: 'flex', flexDirection: 'column', boxShadow: '0 -8px 30px rgba(0,0,0,0.2)' }}>
        <div style={{ flex: 'none', padding: '10px 0 0', display: 'flex', justifyContent: 'center' }}>
          <span aria-hidden="true" style={{ width: 40, height: 4, borderRadius: 9999, background: '#d4d4d4' }} />
        </div>
        <div style={{ flex: 'none', padding: '8px 12px 12px 20px', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, borderBottom: '1px solid #e5e5e5' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, paddingTop: 6 }}>
            <h2 id="visit-title" style={{ margin: 0, fontSize: 20, lineHeight: '26px', fontWeight: 700 }}>{v.title}</h2>
            <p style={{ margin: 0, fontSize: 13, lineHeight: '18px', color: '#525252' }}>
              {fill(v.sub, { t: now })}
              {/* As in the design: "Today at 12:05 · RN 108 (you)". Tapping "RN 108 (you)" changes the staff number. */}
              {staffNumber && !editingWho && <> · <button type="button" onClick={() => setEditingWho(true)} aria-label={`${fill(v.you, { staff: t.history.staff, by: staffNumber })}. ${v.change}`}
                style={{ border: 0, background: 'none', padding: 0, font: 'inherit', color: 'inherit' }}>{fill(v.you, { staff: t.history.staff, by: staffNumber })}</button></>}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label={v.close} style={{ flex: 'none', width: 44, height: 44, border: 0, borderRadius: 10, background: 'transparent', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>
          </button>
        </div>

        {/* The form fills what is left of the sheet and its middle scrolls, so the title and the buttons stay in view. */}
        <form onSubmit={submit} noValidate style={{ flex: '1 1 auto', minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          <div style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 20 }}>
            {editingWho && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label htmlFor="staff-number" style={{ fontSize: 15, fontWeight: 600 }}>{v.who}</label>
                <input id="staff-number" value={who} onChange={(e) => setWho(e.target.value)} autoComplete="off" inputMode="text" maxLength={16}
                  aria-invalid={problems.includes('errWho')} aria-describedby="staff-number-hint" style={{ ...styles.input, maxWidth: 200 }} />
                <p id="staff-number-hint" style={styles.hint}>{v.whoHint}</p>
              </div>
            )}

            <fieldset style={fieldset}>
              <legend style={legend}>{v.givenQ}</legend>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                {([[true, v.yes], [false, v.no]] as const).map(([value, label]) => (
                  <button key={label} type="button" aria-pressed={given === value} onClick={() => setGiven(value)}
                    style={{ ...choice(given === value), height: 52, borderRadius: 10, fontSize: 17, fontWeight: 600 }}>{label}</button>
                ))}
              </div>
            </fieldset>

            {given && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20, padding: 16, border: '1px solid #e5e5e5', borderRadius: 12, background: '#fafafa' }}>
                <fieldset style={fieldset}>
                  <legend style={legend}>{v.medQ}</legend>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {DRUG_CODES.map((code) => (
                      <button key={code} type="button" aria-pressed={drug === code} onClick={() => pickDrug(code)}
                        style={{ ...choice(drug === code), height: 44, padding: '0 14px', borderRadius: 9999, fontSize: 15, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: DRUG_COLORS[code] }} />
                        {code === 'O' ? v.other : t.drugs[code].name}
                      </button>
                    ))}
                  </div>
                  {drug === 'O' && (
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 12 }}>
                      <span style={{ fontSize: 14, fontWeight: 500 }}>{v.otherName}</span>
                      <input value={otherName} onChange={(e) => setOtherName(e.target.value)} maxLength={MAX_MEDICATION_NAME_LENGTH} autoComplete="off" style={styles.input} />
                    </label>
                  )}
                </fieldset>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <label htmlFor="dose-amount" style={{ fontSize: 15, fontWeight: 600 }}>{v.doseQ}</label>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <input id="dose-amount" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder={v.dosePh} autoComplete="off"
                      style={{ ...styles.input, flex: 1, minWidth: 0, fontSize: 18, fontWeight: 600 }} />
                    <div role="group" aria-label={v.unitLabel} style={{ display: 'inline-flex', gap: 2, padding: 3, background: '#f0f0f0', border: '1px solid #e5e5e5', borderRadius: 10 }}>
                      {DOSE_UNITS.map((u) => (
                        <button key={u} type="button" aria-pressed={unit === u} onClick={() => setUnit(u)}
                          style={{ width: 44, height: 40, border: 0, borderRadius: 7, background: unit === u ? '#fff' : 'transparent', color: unit === u ? '#0a0a0a' : '#525252', boxShadow: unit === u ? '0 1px 2px rgba(0,0,0,0.12)' : 'none', fontSize: 15, fontWeight: 600 }}>{u}</button>
                      ))}
                    </div>
                  </div>
                </div>

                <fieldset style={fieldset}>
                  <legend style={legend}>{v.routeQ}</legend>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {ROUTES.map((r) => (
                      <button key={r} type="button" aria-pressed={route === r} onClick={() => setRoute(r)}
                        style={{ ...choice(route === r), height: 44, padding: '0 14px', borderRadius: 9999, fontSize: 15, fontWeight: 600 }}>{v.routes[r]}</button>
                    ))}
                  </div>
                </fieldset>
              </div>
            )}

            <fieldset style={fieldset}>
              <legend style={legend}>{v.painQ}</legend>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 6 }}>
                {PAIN_LEVELS.map((n) => {
                  const on = pain === n;
                  const c = painColors(n);
                  return (
                    <button key={n} type="button" aria-pressed={on} aria-label={`${t.history.pain} ${n}`} onClick={() => setPain(on ? null : n)}
                      style={{ height: 44, borderRadius: 8, border: 0, background: c.bg, color: c.fg, boxShadow: on ? '0 0 0 3px #fff, 0 0 0 5px #0a0a0a' : 'none', fontSize: 17, fontWeight: 700 }}>{n}</button>
                  );
                })}
              </div>
            </fieldset>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label htmlFor="visit-note" style={{ fontSize: 15, fontWeight: 600 }}>{v.noteQ}</label>
              <textarea id="visit-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={v.notePh} maxLength={MAX_NOTE_LENGTH} rows={3}
                style={{ ...styles.input, height: 'auto', padding: '10px 12px', fontFamily: 'inherit', resize: 'vertical' }} />
            </div>

            {(problems.length > 0 || failed) && (
              <div role="alert" style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '12px 14px', borderRadius: 10, background: '#fef2f2', border: '1px solid #fecaca' }}>
                {problems.map((p) => <p key={p} style={{ margin: 0, fontSize: 14, fontWeight: 500, color: '#b91c1c' }}>{v[p]}</p>)}
                {failed && <p style={{ margin: 0, fontSize: 14, fontWeight: 500, color: '#b91c1c' }}>{v.failed}</p>}
              </div>
            )}
          </div>

          <div style={{ flex: 'none', padding: '12px 16px 20px', borderTop: '1px solid #e5e5e5', display: 'flex', gap: 10 }}>
            <button type="button" onClick={onClose} style={{ ...styles.secondary, flex: 1, height: 52, fontSize: 16 }}>{v.cancel}</button>
            <button type="submit" disabled={busy} style={{ ...styles.primary, flex: 1.4, height: 52, gap: 8 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
              {busy ? v.saving : v.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
