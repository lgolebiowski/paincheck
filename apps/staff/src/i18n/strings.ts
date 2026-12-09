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
    title: string; empty: string; loading: string; failed: string; retry: string;
    signOut: string; back: string;
  };
  ward: {
    banner: string; banner1: string; avgResponse: string; filterLabel: string; all: string; attention: string; above: string; noMatch: string;
    attnTitle: string; attnSub: string; medTitle: string; medSub: string; okTitle: string; okSub: string; noReadings: string;
    bed: string; bedAria: string; minAgo: string; hAgo: string; at: string; noMed: string; aria: string; ariaNone: string;
  };
  invite: {
    title: string; scan: string; orType: string; validUntil: string; linkLabel: string; qrLabel: string;
    noCode: string; create: string; creating: string; again: string; failed: string; gone: string; done: string;
  };
  history: {
    empty: string; failed: string; gone: string; retry: string; linked: string; notLinked: string; linkPhone: string;
    title: string; range: string;
    sAvg: string; sOk: string; sResp: string; sChange: string;
    trend: string; ok: string; resp: string; change: string;
    spikeTitle: string; spikeText: string; spikeNoDose: string;
    chartTitle: string; chartHint: string; legendOk: string;
    tReported: string; tOk: string; tNoDose: string; tNext: string; tPost: string; tBy: string;
    tBefore: string; tResp: string; tScheduled: string; tAfter: string; tConfirmed: string;
    chartAria: string; byDrug: string; drugLine: string;
    logTitle: string; dayFilter: string; all: string;
    pain: string; afterDose: string; respAfter: string; scheduled: string; confirmed: string; staff: string;
   
  };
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
    title: 'Patients', empty: 'No patients yet. Patients are added in the management app.', loading: 'Loading patients…',
    failed: 'Could not load patients.', retry: 'Try again', signOut: 'Sign out',
    back: 'Back to patients',
  },
  ward: {
    banner: '{n} patients need attention now', banner1: '1 patient needs attention now', avgResponse: 'Average response today: {m}',
    filterLabel: 'Filter patients', all: 'All', attention: 'Needs attention', above: 'Pain > 3', noMatch: 'No patients match this filter.',
    attnTitle: 'Needs attention', attnSub: 'Waiting {m} min · no medication', medTitle: 'Medicated', medSub: '{m} min after pain {p}',
    okTitle: 'Comfortable', okSub: 'Pain 3 or below', noReadings: 'No readings yet',
    bed: 'Bed {b}', bedAria: ', bed {b}', minAgo: '{m} min ago', hAgo: '{h} h ago', at: 'at {t}', noMed: 'No medication',
    aria: '{name}{bed}, latest pain {p}, {status}. Open pain history.', ariaNone: '{name}{bed}, {status}. Open pain history.',
  },
  invite: {
    title: 'Link phone', scan: 'Ask the patient to scan this with their phone’s camera.',
    orType: 'Or open the patient app and type this code:', validUntil: 'Works once, until {when}.',
    linkLabel: 'Link', qrLabel: 'QR code that opens the patient app with this code',
    noCode: 'Codes are only shown once. Create a new code to link this patient’s phone.',
    create: 'Create code', creating: 'Creating…', again: 'Create a new code',
    failed: 'Could not create a code. Try again.', gone: 'This patient is no longer on the list.', done: 'Done',
  },
  history: {
    empty: 'No pain readings yet.', failed: 'Could not load this patient’s history.', gone: 'This patient is no longer on the list.', retry: 'Try again',
    linked: 'Phone linked {when}', notLinked: 'No phone linked yet', linkPhone: 'Link phone',
    title: 'Pain history',
    range: '{a} · {n} days',
    sAvg: 'Average pain', sOk: 'At acceptable level (≤3)', sResp: 'Staff response', sChange: 'Change after dose',
    trend: '{da} {a} → {db} {b}', ok: '{a} of {b} readings',
    resp: '{c} with no dose within 60 min', change: 'Down after {a} of {b} doses',
    spikeTitle: 'Spike to {p} · {d}, {t}', spikeText: '{drug} given {r} min later. Pain was {after} 30 min after.',
    spikeNoDose: 'No medication was given within 60 min.',
    chartTitle: 'Pain and medication', chartHint: 'Tap a dot or a dose marker for details.', legendOk: 'Acceptable (≤3)',
    tReported: 'Reported by the patient', tOk: 'Within acceptable level (≤3)',
    tNoDose: 'Above 3: no medication within 60 min', tNext: '{drug} given {r} min later',
    tPost: '{c} since {drug} at {t}', tBy: 'Given by {by}', tBefore: 'Pain before: {p} at {t}',
    tResp: 'Response time: {r} min', tScheduled: 'Scheduled dose (pain was 3 or below)',
    tAfter: 'Pain 30 min later: {p} ({c})', tConfirmed: 'Confirmed by the patient',
    chartAria: 'Pain readings from {a} to {b} with medication doses. Average pain {avg}. Highest reading {p} on {d} at {t}.',
    byDrug: 'Effect by medication', drugLine: '{n} · average change {c} after 30 min · ≤3 afterwards in {ok} of {total}',
    logTitle: 'Timeline', dayFilter: 'Show day', all: 'All',
    pain: 'Pain', afterDose: '{c} since dose', respAfter: '{r} min after pain {p}',
    scheduled: 'Scheduled', confirmed: 'patient confirmed', staff: 'RN',
   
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
    title: 'Pacjenci', empty: 'Brak pacjentów. Pacjentów dodaje się w aplikacji do zarządzania.', loading: 'Wczytywanie pacjentów…',
    failed: 'Nie udało się wczytać pacjentów.', retry: 'Spróbuj ponownie', signOut: 'Wyloguj',
    back: 'Wróć do listy pacjentów',
  },
  ward: {
    banner: 'Pacjenci wymagający uwagi: {n}', banner1: 'Pacjenci wymagający uwagi: 1', avgResponse: 'Średni czas reakcji dziś: {m}',
    filterLabel: 'Filtruj pacjentów', all: 'Wszyscy', attention: 'Wymaga uwagi', above: 'Ból > 3', noMatch: 'Brak pacjentów dla tego filtra.',
    attnTitle: 'Wymaga uwagi', attnSub: 'Czeka {m} min · bez leku', medTitle: 'Podano lek', medSub: '{m} min po bólu {p}',
    okTitle: 'Komfort', okSub: 'Ból 3 lub mniej', noReadings: 'Brak odczytów',
    bed: 'Łóżko {b}', bedAria: ', łóżko {b}', minAgo: '{m} min temu', hAgo: '{h} godz. temu', at: 'o {t}', noMed: 'Brak leku',
    aria: '{name}{bed}, ostatni ból {p}, {status}. Otwórz historię bólu.', ariaNone: '{name}{bed}, {status}. Otwórz historię bólu.',
  },
  invite: {
    title: 'Połącz telefon', scan: 'Poproś pacjenta o zeskanowanie kodu aparatem telefonu.',
    orType: 'Albo otwórz aplikację pacjenta i wpisz ten kod:', validUntil: 'Działa raz, do {when}.',
    linkLabel: 'Link', qrLabel: 'Kod QR otwierający aplikację pacjenta z tym kodem',
    noCode: 'Kody są pokazywane tylko raz. Utwórz nowy kod, aby połączyć telefon pacjenta.',
    create: 'Utwórz kod', creating: 'Tworzenie…', again: 'Utwórz nowy kod',
    failed: 'Nie udało się utworzyć kodu. Spróbuj ponownie.', gone: 'Tego pacjenta nie ma już na liście.', done: 'Gotowe',
  },
  history: {
    empty: 'Brak odczytów bólu.', failed: 'Nie udało się wczytać historii pacjenta.', gone: 'Tego pacjenta nie ma już na liście.', retry: 'Spróbuj ponownie',
    linked: 'Telefon połączony {when}', notLinked: 'Telefon nie jest jeszcze połączony', linkPhone: 'Połącz telefon',
    title: 'Historia bólu',
    range: '{a} · {n} dni',
    sAvg: 'Średni ból', sOk: 'Na poziomie akceptowalnym (≤3)', sResp: 'Reakcja personelu', sChange: 'Zmiana po leku',
    trend: '{da} {a} → {db} {b}', ok: '{a} z {b} odczytów',
    resp: '{c} bez leku w ciągu 60 min', change: 'Spadek po {a} z {b} dawek',
    spikeTitle: 'Skok do {p} · {d}, {t}', spikeText: '{drug} podana po {r} min. Po 30 min ból wynosił {after}.',
    spikeNoDose: 'Nie podano leku w ciągu 60 min.',
    chartTitle: 'Ból i leki', chartHint: 'Dotknij kropki lub znacznika leku, aby zobaczyć szczegóły.', legendOk: 'Akceptowalny (≤3)',
    tReported: 'Zgłoszone przez pacjenta', tOk: 'Na poziomie akceptowalnym (≤3)',
    tNoDose: 'Powyżej 3: brak leku w ciągu 60 min', tNext: '{drug}: podano po {r} min',
    tPost: '{c} od podania: {drug}, {t}', tBy: 'Podał(a): {by}', tBefore: 'Ból przed: {p} o {t}',
    tResp: 'Czas reakcji: {r} min', tScheduled: 'Dawka planowa (ból 3 lub mniej)',
    tAfter: 'Ból po 30 min: {p} ({c})', tConfirmed: 'Potwierdzone przez pacjenta',
    chartAria: 'Odczyty bólu od {a} do {b} z podanymi lekami. Średni ból {avg}. Najwyższy odczyt {p}: {d}, {t}.',
    byDrug: 'Skuteczność leków', drugLine: '{n} · średnia zmiana {c} po 30 min · ≤3 po podaniu: {ok} z {total}',
    logTitle: 'Oś czasu', dayFilter: 'Pokaż dzień', all: 'Wszystkie',
    pain: 'Ból', afterDose: '{c} od podania leku', respAfter: '{r} min po zgłoszeniu bólu {p}',
    scheduled: 'Planowo', confirmed: 'potwierdzone przez pacjenta', staff: 'Piel.',
   
  },

};

export const STRINGS: Record<Lang, Strings> = { en, pl };
