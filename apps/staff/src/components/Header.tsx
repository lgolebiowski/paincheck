import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LangToggle } from '@paincheck/shared/components/LangToggle';
import { useLang } from '../i18n/LangContext';

/**
 * Sticky screen header: screen title with the app name under it, optional back link and actions, and the language switch.
 * Layout follows the staff app design's patient list.
 */
export function Header({ title, back, actions }: { title: string; back?: { to: string; label: string }; actions?: ReactNode }) {
  const { t } = useLang();
  return (
    <header style={{ position: 'sticky', top: 0, zIndex: 2, background: '#fff', borderBottom: '1px solid #e5e5e5', padding: back ? '12px 12px 12px 8px' : '12px 12px 12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
        {back && (
          <Link to={back.to} aria-label={back.label} style={{ width: 44, height: 44, flex: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: 10 }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
          </Link>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <h1 style={{ margin: 0, fontSize: 20, lineHeight: '26px', fontWeight: 700 }}>{title}</h1>
          <span style={{ fontSize: 13, color: '#525252' }}>{t.app.name}</span>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 'none' }}>
        {actions}
        <LangToggle size="sm" />
      </div>
    </header>
  );
}

/** Shared look for the staff app's form controls and buttons. */
export const styles = {
  screen: { flex: 1, minHeight: 0, overflowY: 'auto', background: '#fafafa' },
  body: { padding: '16px 16px 32px', display: 'flex', flexDirection: 'column', gap: 14 },
  card: { padding: '12px 12px 12px 14px', borderRadius: 12, background: '#fff', border: '1px solid #e5e5e5' },
  input: { height: 48, width: '100%', borderRadius: 10, border: '1px solid #d4d4d4', padding: '0 12px', fontSize: 16, background: '#fff' },
  primary: { height: 48, padding: '0 18px', borderRadius: 10, border: 0, background: '#171717', color: '#fafafa', fontSize: 16, fontWeight: 600, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' },
  secondary: { height: 40, padding: '0 12px', borderRadius: 10, border: '1px solid #d4d4d4', background: '#fff', color: '#0a0a0a', fontSize: 14, fontWeight: 600 },
  hint: { margin: 0, fontSize: 14, lineHeight: '20px', color: '#525252' },
  error: { margin: 0, fontSize: 14, lineHeight: '20px', color: '#b91c1c', fontWeight: 600 },
} as const;
