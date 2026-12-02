export type PainLevel = number; // integer 0..10
export type DrugCode = 'P' | 'M';
export type Lang = 'en' | 'pl';

/** A pain level reported by the patient. `at` is epoch milliseconds. */
export interface Reading {
  id: string;
  at: number;
  level: PainLevel;
}

/** A medication dose given by staff. `at` is epoch milliseconds. */
export interface Dose {
  id: string;
  at: number;
  drug: DrugCode;
  /** Staff identifier, e.g. "214". */
  by: string;
}

export interface PatientData {
  readings: Reading[];
  doses: Dose[];
}

/** A patient, added in the management app. `id` is made by the server and never shown. */
export interface Patient {
  id: string;
  /** Shown to staff to recognise the patient (e.g. a bed or room); unique across patients. Not the patient's name. */
  displayId: string;
  /** Optional free-text note shown with the displayId. */
  description?: string;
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
