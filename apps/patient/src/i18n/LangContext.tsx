import type { ReactNode } from 'react';
import type { Lang } from '@paincheck/shared/domain/types';
import { LangProvider as SharedLangProvider, useLangState, type LangState } from '@paincheck/shared/i18n/LangContext';
import { syncPushLanguage } from '../push/subscription';
import { STRINGS, type Strings } from './strings';

/** Reminders are written in the language the patient picked, so the server is told when it changes. */
const onLangChange = (l: Lang) => void syncPushLanguage(l);

export function LangProvider({ children }: { children: ReactNode }) {
  return <SharedLangProvider onChange={onLangChange}>{children}</SharedLangProvider>;
}

/** The current language, its setter, and this app's strings for it. */
export function useLang(): LangState & { t: Strings } {
  const { lang, setLang } = useLangState();
  return { lang, setLang, t: STRINGS[lang] };
}
