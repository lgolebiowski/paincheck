import { useState, type FormEvent } from 'react';
import { Header, styles } from '../components/Header';
import { useLang } from '../i18n/LangContext';
import { useSession } from '../session/Session';

type Problem = 'required' | 'rejected' | 'unavailable' | 'offline';

export function SignIn() {
  const { t } = useLang();
  const { signIn } = useSession();
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const s = t.signIn;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!key.trim()) return setProblem('required');
    setBusy(true);
    setProblem(null);
    try {
      const result = await signIn(key);
      // On success this screen is replaced by the app.
      if (result !== 'ok') {
        setProblem(result);
        setBusy(false);
      }
    } catch {
      setProblem('offline');
      setBusy(false);
    }
  };

  return (
    <div style={styles.screen}>
      <Header title={s.title} />
      <form onSubmit={submit} noValidate style={styles.body}>
        <p style={styles.hint}>{s.intro}</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label htmlFor="staff-key" style={{ fontSize: 15, fontWeight: 600 }}>{s.key}</label>
          <input id="staff-key" type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false}
            aria-invalid={problem === 'required' || problem === 'rejected'} aria-describedby={problem ? 'staff-key-error' : undefined} style={styles.input} />
          {problem && <p id="staff-key-error" role="alert" style={styles.error}>{s[problem]}</p>}
        </div>
        <button type="submit" disabled={busy} style={styles.primary}>{busy ? s.busy : s.submit}</button>
      </form>
    </div>
  );
}
