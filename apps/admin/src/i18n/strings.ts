import type { Lang } from '@paincheck/shared/domain/types';
import { CORE_STRINGS, type CoreStrings } from '@paincheck/shared/i18n/core';

/** The management app's strings: the shared core plus this app's screens. */
export interface Strings extends CoreStrings {
  app: { name: string };
  signIn: {
    title: string; intro: string; key: string; submit: string; busy: string;
    required: string; rejected: string; unavailable: string; offline: string;
  };
  patients: {
    title: string; add: string; empty: string; loading: string; failed: string; retry: string; signOut: string;
    displayId: string; displayIdHint: string; bed: string; bedHint: string; bedLine: string; invalidBed: string; description: string; descriptionHint: string; save: string; saving: string; cancel: string;
    invalidDisplayId: string; invalidDescription: string; duplicate: string; addFailed: string; added: string;
    delete: string; deleteAria: string; confirmTitle: string; confirmText: string; confirmDelete: string; deleting: string;
    deleteFailed: string; deleted: string; phoneLinked: string;
  };
}

const en: Strings = {
  ...CORE_STRINGS.en,
  app: { name: 'Pain check · Management' },
  signIn: {
    title: 'Management sign-in', intro: 'Enter the admin key. You only need to do this once on this device.',
    key: 'Admin key', submit: 'Sign in', busy: 'Checking…',
    required: 'Enter the admin key.', rejected: 'That key was not accepted.',
    unavailable: 'Management access is not set up on this server yet.', offline: 'Could not reach the server. Try again.',
  },
  patients: {
    title: 'Patients', add: 'Add patient', empty: 'No patients yet.', loading: 'Loading patients…',
    failed: 'Could not load patients.', retry: 'Try again', signOut: 'Sign out',
    displayId: 'Display ID', displayIdHint: 'Shown to staff, e.g. a bed or room. Must be unique; not the patient’s name. Up to {max} characters.',
    bed: 'Bed (optional)', bedHint: 'e.g. 12 or 4B. Staff see it as “Bed 12”.', bedLine: 'Bed {b}', invalidBed: 'The bed can be up to {max} characters.',
    description: 'Description (optional)', descriptionHint: 'Up to {max} characters.',
    save: 'Add', saving: 'Adding…', cancel: 'Cancel',
    invalidDisplayId: 'Enter a display ID of up to {max} characters.', invalidDescription: 'The description can be up to {max} characters.',
    duplicate: 'Another patient already has this display ID.', addFailed: 'Could not add the patient. Try again.', added: '{id} added.',
    delete: 'Delete', deleteAria: 'Delete {id}', confirmTitle: 'Delete {id}?',
    confirmText: 'This removes the patient and all their pain readings and doses, and disconnects their phone. It can’t be undone.',
    confirmDelete: 'Delete patient', deleting: 'Deleting…', deleteFailed: 'Could not delete the patient. Try again.', deleted: '{id} deleted.',
    phoneLinked: 'Phone linked',
  },
};

const pl: Strings = {
  ...CORE_STRINGS.pl,
  app: { name: 'Ocena bólu · Zarządzanie' },
  signIn: {
    title: 'Logowanie do zarządzania', intro: 'Wpisz klucz administratora. Na tym urządzeniu trzeba to zrobić tylko raz.',
    key: 'Klucz administratora', submit: 'Zaloguj', busy: 'Sprawdzanie…',
    required: 'Wpisz klucz administratora.', rejected: 'Ten klucz nie został przyjęty.',
    unavailable: 'Zarządzanie nie jest jeszcze skonfigurowane na tym serwerze.', offline: 'Brak połączenia z serwerem. Spróbuj ponownie.',
  },
  patients: {
    title: 'Pacjenci', add: 'Dodaj pacjenta', empty: 'Brak pacjentów.', loading: 'Wczytywanie pacjentów…',
    failed: 'Nie udało się wczytać pacjentów.', retry: 'Spróbuj ponownie', signOut: 'Wyloguj',
    displayId: 'Identyfikator', displayIdHint: 'Widoczny dla personelu, np. łóżko lub sala. Musi być unikalny; nie imię i nazwisko. Do {max} znaków.',
    bed: 'Łóżko (opcjonalnie)', bedHint: 'np. 12 lub 4B. Personel zobaczy „Łóżko 12”.', bedLine: 'Łóżko {b}', invalidBed: 'Oznaczenie łóżka może mieć do {max} znaków.',
    description: 'Opis (opcjonalnie)', descriptionHint: 'Do {max} znaków.',
    save: 'Dodaj', saving: 'Dodawanie…', cancel: 'Anuluj',
    invalidDisplayId: 'Wpisz identyfikator (do {max} znaków).', invalidDescription: 'Opis może mieć do {max} znaków.',
    duplicate: 'Inny pacjent ma już ten identyfikator.', addFailed: 'Nie udało się dodać pacjenta. Spróbuj ponownie.', added: 'Dodano: {id}.',
    delete: 'Usuń', deleteAria: 'Usuń: {id}', confirmTitle: 'Usunąć: {id}?',
    confirmText: 'Spowoduje to usunięcie pacjenta wraz ze wszystkimi odczytami bólu i dawkami oraz odłączenie jego telefonu. Tej operacji nie można cofnąć.',
    confirmDelete: 'Usuń pacjenta', deleting: 'Usuwanie…', deleteFailed: 'Nie udało się usunąć pacjenta. Spróbuj ponownie.', deleted: 'Usunięto: {id}.',
    phoneLinked: 'Telefon połączony',
  },
};

export const STRINGS: Record<Lang, Strings> = { en, pl };
