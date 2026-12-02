import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Lang } from '../domain/types';

const KEY = 'painApp.lang';

function readLang(): Lang {
  try {
    const s = window.localStorage.getItem(KEY);
    if (s === 'en' || s === 'pl') return s;
  } catch {
    // ignore
  }
  return 'en';
}

export interface LangState { lang: Lang; setLang: (l: Lang) => void }
const Ctx = createContext<LangState | null>(null);

/**
 * The chosen UI language: remembered in localStorage (`painApp.lang`), kept in sync across tabs, and set on `<html lang>`.
 * Each app pairs it with its own strings. `onChange` runs when the user picks a language.
 */
export function LangProvider({ children, onChange }: { children: ReactNode; onChange?: (l: Lang) => void }) {
  const [lang, setLangState] = useState<Lang>(readLang);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY && (e.newValue === 'en' || e.newValue === 'pl')) setLangState(e.newValue);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    try { window.localStorage.setItem(KEY, l); } catch { /* ignore */ }
    setLangState(l);
    onChange?.(l);
  }, [onChange]);

  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLangState(): LangState {
  const c = useContext(Ctx);
  if (!c) throw new Error('useLangState must be used inside LangProvider');
  return c;
}
