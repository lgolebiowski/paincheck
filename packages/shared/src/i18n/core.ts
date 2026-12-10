import type { DrugCode, Lang } from '../domain/types';

/** Strings every app needs: number/date locale, the language switch, and the pain-scale and drug vocabulary. Apps extend this. */
export interface CoreStrings {
  locale: string;
  langLabel: string;
  labels: [string, string, string, string, string];
  descs: [string, string, string, string, string];
  drugs: Record<DrugCode, { name: string; dose: string; route: string }>;
  doseWord: (n: number) => string;
}

export const CORE_STRINGS: Record<Lang, CoreStrings> = {
  en: {
    locale: 'en-AU',
    langLabel: 'Language',
    labels: ['No pain', 'Mild', 'Moderate', 'Severe', 'Worst possible'],
    descs: ['no pain', 'mild pain', 'moderate pain', 'severe pain', 'worst possible pain'],
    drugs: { P: { name: 'Paracetamol', dose: '1 g', route: 'oral' }, M: { name: 'Morphine', dose: '2.5 mg', route: 'IV' }, I: { name: 'Ibuprofen', dose: '400 mg', route: 'oral' }, O: { name: 'Other', dose: '', route: '' } },
    doseWord: (n) => `${n} ${n === 1 ? 'dose' : 'doses'}`,
  },
  pl: {
    locale: 'pl-PL',
    langLabel: 'Język',
    labels: ['Brak bólu', 'Łagodny', 'Umiarkowany', 'Silny', 'Najgorszy możliwy'],
    descs: ['brak bólu', 'łagodny ból', 'umiarkowany ból', 'silny ból', 'najgorszy możliwy ból'],
    drugs: { P: { name: 'Paracetamol', dose: '1 g', route: 'doustnie' }, M: { name: 'Morfina', dose: '2,5 mg', route: 'dożylnie' }, I: { name: 'Ibuprofen', dose: '400 mg', route: 'doustnie' }, O: { name: 'Inny', dose: '', route: '' } },
    doseWord: (n) => {
      if (n === 1) return '1 dawka';
      const a = n % 10;
      const b = n % 100;
      return `${n} ${a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'dawki' : 'dawek'}`;
    },
  },
};

/** Replaces `{name}` placeholders with values; unknown placeholders are left as they are. */
export function fill(s: string, vars: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] != null ? String(vars[k]) : m));
}
