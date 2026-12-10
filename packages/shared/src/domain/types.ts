export type PainLevel = number; // integer 0..10
/** Paracetamol, Morphine, Ibuprofen, or Other (named in `Dose.name`). */
export type DrugCode = 'P' | 'M' | 'I' | 'O';
export type DoseUnit = 'mg' | 'g' | 'ml';
/** oral, intravenous, intramuscular, subcutaneous. */
export type Route = 'oral' | 'iv' | 'im' | 'sc';
export type Lang = 'en' | 'pl';

/** A pain level. `at` is epoch milliseconds. */
export interface Reading {
  id: string;
  at: number;
  level: PainLevel;
  /** Staff number when staff recorded it at a visit; absent when the patient reported it on their phone. */
  by?: string;
}

/** A medication dose given by staff. `at` is epoch milliseconds. */
export interface Dose {
  id: string;
  at: number;
  drug: DrugCode;
  /** Staff identifier, e.g. "214". */
  by: string;
  /** Amount, unit and route as given. Absent on older doses, which used each drug's usual dose. */
  amount?: number;
  unit?: DoseUnit;
  route?: Route;
  /** The medication's name when `drug` is 'O' (other). */
  name?: string;
  /** Staff notes from the visit. */
  note?: string;
}

/** A staff visit at which no medication was given (visits with medication are stored as their dose). */
export interface VisitNote {
  id: string;
  at: number;
  by: string;
  note?: string;
}

export interface PatientData {
  readings: Reading[];
  doses: Dose[];
  /** Visits without medication; omitted when there are none. */
  visits?: VisitNote[];
}

/** A patient, added in the management app. `id` is made by the server and never shown. */
export interface Patient {
  id: string;
  /** Shown to staff to recognise the patient (e.g. a bed or room); unique across patients. Not the patient's name. */
  displayId: string;
  /** Optional free-text note shown with the displayId. */
  description?: string;
  /** Optional bed, e.g. "12" or "4B"; staff screens show it as "Bed 12". */
  bed?: string;
  /** Epoch milliseconds. */
  createdAt: number;
  /** When a phone last joined with one of the patient's invite codes (epoch ms); absent until then. */
  linkedAt?: number;
}

/** A single-use code that links a patient's phone to a patient on the staff list. */
export interface Invite {
  code: string;
  patientId: string;
  /** Epoch milliseconds; the code stops working after this. */
  expiresAt: number;
}

/** A patient as the staff list shows them: their latest reading and dose, plus the last 24 hours (for today's response times). */
export interface PatientOverview extends Patient {
  latestReading?: Reading;
  lastDose?: Dose;
  /** Readings and doses from the last 24 hours. */
  recent: PatientData;
}
