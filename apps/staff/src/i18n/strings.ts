import type { Lang } from '@paincheck/shared/domain/types';
import { CORE_STRINGS, type CoreStrings } from '@paincheck/shared/i18n/core';

/** The staff app's strings: the shared core (locale, pain scale, drugs) plus this app's screens. */
export interface Strings extends CoreStrings {
  app: { name: string };
  signIn: {
    title: string; intro: string; key: string; submit: string; busy: string;
    required: string; rejected: string; unavailable: string; offline: string;
  };
  patients: {
    title: string; add: string; empty: string; loading: string; failed: string; retry: string;
    added: string; addedAt: string; signOut: string;
  };
  add: { title: string; back: string; label: string; hint: string; submit: string; busy: string; invalid: string; failed: string };
}

const en: Strings = {
  ...CORE_STRINGS.en,
  app: { name: 'Pain check · Staff' },
  signIn: {
    title: 'Staff sign-in', intro: 'Enter the staff key. You only need to do this once on this device.',
    key: 'Staff key', submit: 'Sign in', busy: 'Checking…',
    required: 'Enter the staff key.', rejected: 'That key was not accepted.',
    unavailable: 'Staff access is not set up on this server yet.', offline: 'Could not reach the server. Try again.',
  },
  patients: {
    title: 'Patients', add: 'Add patient', empty: 'No patients yet.', loading: 'Loading patients…',
    failed: 'Could not load patients.', retry: 'Try again', added: '{label} added.', addedAt: 'Added {when}', signOut: 'Sign out',
  },
  add: {
    title: 'Add patient', back: 'Back to patients', label: 'Bed or room',
    hint: 'Use a bed or room label, not the patient’s name. Up to {max} characters.',
    submit: 'Add patient', busy: 'Adding…',
    invalid: 'Enter a bed or room label of up to {max} characters.', failed: 'Could not add the patient. Try again.',
  },
};

const pl: Strings = {
  ...CORE_STRINGS.pl,
  app: { name: 'Ocena bólu · Personel' },
  signIn: {
    title: 'Logowanie personelu', intro: 'Wpisz klucz personelu. Na tym urządzeniu trzeba to zrobić tylko raz.',
    key: 'Klucz personelu', submit: 'Zaloguj', busy: 'Sprawdzanie…',
    required: 'Wpisz klucz personelu.', rejected: 'Ten klucz nie został przyjęty.',
    unavailable: 'Dostęp dla personelu nie jest jeszcze skonfigurowany na tym serwerze.', offline: 'Brak połączenia z serwerem. Spróbuj ponownie.',
  },
  patients: {
    title: 'Pacjenci', add: 'Dodaj pacjenta', empty: 'Brak pacjentów.', loading: 'Wczytywanie pacjentów…',
    failed: 'Nie udało się wczytać pacjentów.', retry: 'Spróbuj ponownie', added: 'Dodano: {label}.', addedAt: 'Dodano {when}', signOut: 'Wyloguj',
  },
  add: {
    title: 'Dodaj pacjenta', back: 'Wróć do listy pacjentów', label: 'Łóżko lub sala',
    hint: 'Wpisz oznaczenie łóżka lub sali, nie imię i nazwisko pacjenta. Do {max} znaków.',
    submit: 'Dodaj pacjenta', busy: 'Dodawanie…',
    invalid: 'Wpisz oznaczenie łóżka lub sali (do {max} znaków).', failed: 'Nie udało się dodać pacjenta. Spróbuj ponownie.',
  },
};

export const STRINGS: Record<Lang, Strings> = { en, pl };
