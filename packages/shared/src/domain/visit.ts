import type { DoseUnit, DrugCode, Route } from './types';

export const DRUG_CODES: readonly DrugCode[] = ['P', 'M', 'I', 'O'];
export const DOSE_UNITS: readonly DoseUnit[] = ['mg', 'g', 'ml'];
export const ROUTES: readonly Route[] = ['oral', 'iv', 'im', 'sc'];
export const MAX_NOTE_LENGTH = 500;
export const MAX_MEDICATION_NAME_LENGTH = 60;
export const MAX_AMOUNT = 100_000;

/** Usual dose of each listed drug, filled in when staff pick it. */
export const DOSE_PRESETS: Record<Exclude<DrugCode, 'O'>, { amount: number; unit: DoseUnit; route: Route }> = {
  P: { amount: 1, unit: 'g', route: 'oral' },
  M: { amount: 2.5, unit: 'mg', route: 'iv' },
  I: { amount: 400, unit: 'mg', route: 'oral' },
};

const STAFF_NUMBER = /^[A-Za-z0-9]{1,16}$/;
const RECORD_ID = /^[A-Za-z0-9_-]{1,64}$/;
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Collapses whitespace and trims; null if empty, too long or containing control/invisible formatting characters. */
function text(x: unknown, max: number): string | null {
  if (typeof x !== 'string') return null;
  const s = x.replace(/\s+/g, ' ').trim();
  if (s.length === 0 || s.length > max) return null;
  return /[\p{Cc}\p{Cf}]/u.test(s) ? null : s;
}

/** A staff number such as "214" or "RN108": 1–16 letters and digits. Null if invalid. */
export function parseStaffNumber(x: unknown): string | null {
  return typeof x === 'string' && STAFF_NUMBER.test(x.trim()) ? x.trim() : null;
}

/** An amount as typed ("2.5" or "2,5") or a number; must be above 0 and at most MAX_AMOUNT. Null if invalid. */
export function parseAmount(x: unknown): number | null {
  const n = typeof x === 'number' ? x : typeof x === 'string' && /^\s*\d+([.,]\d+)?\s*$/.test(x) ? Number(x.trim().replace(',', '.')) : NaN;
  return Number.isFinite(n) && n > 0 && n <= MAX_AMOUNT ? n : null;
}

export interface Medication { drug: DrugCode; name?: string; amount: number; unit: DoseUnit; route: Route }

/** What staff record at a visit. The time is the server's "now". */
export interface VisitInput {
  /** Made by the client, so a retried save is not stored twice. */
  id: string;
  by: string;
  /** Absent when no medication was given. */
  medication?: Medication;
  /** Pain the patient reported at the visit, 0–10. */
  pain?: number;
  note?: string;
}

function parseMedication(x: unknown): Medication | null {
  if (!isObj(x) || !DRUG_CODES.includes(x.drug as DrugCode)) return null;
  const drug = x.drug as DrugCode;
  const amount = parseAmount(x.amount);
  if (amount === null || !DOSE_UNITS.includes(x.unit as DoseUnit) || !ROUTES.includes(x.route as Route)) return null;
  const med: Medication = { drug, amount, unit: x.unit as DoseUnit, route: x.route as Route };
  if (drug === 'O') {
    const name = text(x.name, MAX_MEDICATION_NAME_LENGTH);
    if (!name) return null;
    med.name = name;
  }
  return med;
}

/** Validates a visit sent by the staff app. Null if anything is invalid. */
export function parseVisit(x: unknown): VisitInput | null {
  if (!isObj(x) || typeof x.id !== 'string' || !RECORD_ID.test(x.id)) return null;
  const by = parseStaffNumber(x.by);
  if (!by) return null;
  const visit: VisitInput = { id: x.id, by };
  if (x.medication !== undefined && x.medication !== null) {
    const med = parseMedication(x.medication);
    if (!med) return null;
    visit.medication = med;
  }
  if (x.pain !== undefined && x.pain !== null) {
    if (typeof x.pain !== 'number' || !Number.isInteger(x.pain) || x.pain < 0 || x.pain > 10) return null;
    visit.pain = x.pain;
  }
  if (x.note !== undefined && x.note !== null && !(typeof x.note === 'string' && x.note.trim() === '')) {
    const note = text(x.note, MAX_NOTE_LENGTH);
    if (!note) return null;
    visit.note = note;
  }
  return visit;
}
