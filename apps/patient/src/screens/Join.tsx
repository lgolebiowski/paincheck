import { useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { LangToggle } from '@paincheck/shared/components/LangToggle';
import { codeFromHash, formatInviteCode, normalizeInviteCode } from '@paincheck/shared/domain/invite';
import { useLang } from '../i18n/LangContext';

type Problem = 'invalid' | 'rejected' | 'offline';

/**
 * Links this phone to a patient staff added. The QR code opens `/join#CODE`, which fills in the code; without it the
 * patient types the code (e.g. on iPhone, where the Home Screen app does not share Safari's storage).
 * Joining always takes a tap, so nothing (a link preview, a double-run effect) can use up the single-use code by accident.
 */
export function Join({ join, onLinked }: { join: (code: string) => Promise<string | null>; onLinked: (patientId: string) => void }) {
  const { t } = useLang();
  const fromLink = codeFromHash(useLocation().hash);
  const [code, setCode] = useState(fromLink ? formatInviteCode(fromLink) : '');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const j = t.join;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = normalizeInviteCode(code);
    if (!clean) return setProblem('invalid');
    setBusy(true);
    setProblem(null);
    try {
      const patientId = await join(clean);
      if (patientId) return onLinked(patientId);
      setProblem('rejected');
    } catch {
      setProblem('offline');
    }
    setBusy(false);
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <header style={{ padding: '20px 20px 16px', display: 'flex', flexDirection: 'column', gap: 12, borderBottom: '1px solid #e5e5e5' }}>
        <div style={{ display: 'flex', justifyContent: 'flex-start' }}><LangToggle /></div>
        <h1 style={{ margin: 0, fontSize: 28, lineHeight: '34px', fontWeight: 700, letterSpacing: '-0.02em' }}>{j.title}</h1>
        <p style={{ margin: 0, fontSize: 16, lineHeight: '22px', color: '#525252' }}>{j.intro}</p>
      </header>
      <form onSubmit={submit} noValidate style={{ flex: 1, padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label htmlFor="invite-code" style={{ fontSize: 18, fontWeight: 600 }}>{j.code}</label>
          <input id="invite-code" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false}
            aria-invalid={problem === 'invalid' || problem === 'rejected'} aria-describedby={problem ? 'invite-code-error' : undefined}
            style={{ height: 64, borderRadius: 10, border: '1px solid #d4d4d4', padding: '0 16px', fontSize: 26, fontWeight: 600, letterSpacing: '0.08em', fontFamily: 'inherit' }} />
          {problem && <p id="invite-code-error" role="alert" style={{ margin: 0, fontSize: 16, lineHeight: '22px', color: '#b91c1c', fontWeight: 600 }}>{j[problem]}</p>}
        </div>
        <button type="submit" disabled={busy} className="btn btn-primary">{busy ? j.busy : j.submit}</button>
      </form>
    </div>
  );
}
