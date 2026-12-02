import { useLangState, type LangState } from '@paincheck/shared/i18n/LangContext';
import { STRINGS, type Strings } from './strings';

export { LangProvider } from '@paincheck/shared/i18n/LangContext';

/** The current language, its setter, and this app's strings for it. */
export function useLang(): LangState & { t: Strings } {
  const { lang, setLang } = useLangState();
  return { lang, setLang, t: STRINGS[lang] };
}
