import type { Lang } from '@paincheck/shared/domain/types';
import { CORE_STRINGS, type CoreStrings } from '@paincheck/shared/i18n/core';

/** The patient app's strings: the shared core (locale, pain scale, drugs) plus this app's screens. */
export interface Strings extends CoreStrings {
  join: { title: string; intro: string; code: string; submit: string; busy: string; invalid: string; rejected: string; offline: string };
  pick: { title: string; sub: string; painLevel: string };
  confirm: { title: string; youChose: string; yes: string; no: string };
  saved: { thanks: string; recorded: string; recordedAt: string; done: string };
  push: {
    enable: string; disable: string; on: string; off: string; denied: string; unsupported: string;
    error: string; test: string; iosHint: string;
  };
}

const en: Strings = {
  ...CORE_STRINGS.en,
  join: {
    title: 'Connect your phone', intro: 'Scan the QR code from your nurse, or type the code they gave you.',
    code: 'Code', submit: 'Connect', busy: 'Connecting…',
    invalid: 'Enter the 10-character code, for example ABCDE-FGHJK.',
    rejected: 'That code did not work. It may have been used or expired. Ask your nurse for a new one.',
    offline: 'Could not connect. Check your internet connection and try again.',
  },
  pick: {
    title: 'How much pain are you in right now?',
    sub: 'Tap one number. 0 is no pain, 10 is the worst pain possible.',
    painLevel: 'Pain level',
  },
  confirm: { title: 'Are you sure?', youChose: 'You chose pain level', yes: 'Yes', no: 'No' },
  saved: { thanks: 'Thank you', recorded: 'Your pain level has been recorded.', recordedAt: 'Recorded at', done: 'Done' },
  push: {
    enable: 'Turn on reminders', disable: 'Turn off', on: 'Reminders are on', off: 'Reminders are off',
    denied: 'Notifications are blocked in your browser settings.', unsupported: 'Reminders are not supported in this browser.',
    error: 'Could not turn on reminders. Please try again.', test: 'Send test reminder',
    iosHint: 'On iPhone: tap Share, then “Add to Home Screen”, and open the app from there.',
  },
};

const pl: Strings = {
  ...CORE_STRINGS.pl,
  join: {
    title: 'Połącz telefon', intro: 'Zeskanuj kod QR od pielęgniarki lub wpisz otrzymany kod.',
    code: 'Kod', submit: 'Połącz', busy: 'Łączenie…',
    invalid: 'Wpisz 10-znakowy kod, na przykład ABCDE-FGHJK.',
    rejected: 'Ten kod nie działa. Mógł zostać już użyty lub wygasnąć. Poproś pielęgniarkę o nowy.',
    offline: 'Brak połączenia. Sprawdź internet i spróbuj ponownie.',
  },
  pick: {
    title: 'Jak bardzo Cię teraz boli?',
    sub: 'Dotknij jednej liczby. 0 to brak bólu, 10 to najgorszy możliwy ból.',
    painLevel: 'Poziom bólu',
  },
  confirm: { title: 'Czy na pewno?', youChose: 'Wybrano poziom bólu', yes: 'Tak', no: 'Nie' },
  saved: { thanks: 'Dziękujemy', recorded: 'Twój poziom bólu został zapisany.', recordedAt: 'Zapisano o', done: 'Gotowe' },
  push: {
    enable: 'Włącz przypomnienia', disable: 'Wyłącz', on: 'Przypomnienia są włączone', off: 'Przypomnienia są wyłączone',
    denied: 'Powiadomienia są zablokowane w ustawieniach przeglądarki.', unsupported: 'Ta przeglądarka nie obsługuje przypomnień.',
    error: 'Nie udało się włączyć przypomnień. Spróbuj ponownie.', test: 'Wyślij testowe przypomnienie',
    iosHint: 'Na iPhonie: dotknij Udostępnij, potem „Dodaj do ekranu początkowego” i otwórz aplikację stamtąd.',
  },
};

export const STRINGS: Record<Lang, Strings> = { en, pl };
