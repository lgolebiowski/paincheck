import type { Dose, DrugCode, Invite, Lang, Patient, PatientData, PatientOverview, Reading, VisitNote } from '@paincheck/shared/domain/types';

export type { Dose, DrugCode, Invite, Lang, Patient, PatientData, PatientOverview, Reading, VisitNote };

export interface StoredSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  lang: Lang;
}

export interface PendingReminder {
  id: string;
  /** Epoch ms when the push should be sent. */
  dueAt: number;
  kind: 'dose' | 'snooze';
  /** Drug of the dose that triggered it (dose reminders only). */
  drug?: DrugCode;
}

/** Everything stored for one patient (one app instance). */
export interface PatientRecord {
  subscriptions: StoredSubscription[];
  reminders: PendingReminder[];
  readings: Reading[];
  doses: Dose[];
  /** Staff visits without medication (absent in files written before visits existed). */
  visits?: VisitNote[];
  /** Set when staff added this patient; only these patients are on the staff list. */
  profile?: Patient;
}

export interface Db {
  patients: Record<string, PatientRecord>;
  /** Unused invite codes, by code. */
  invites: Record<string, Invite>;
}

export interface PushPayload {
  title: string;
  body: string;
  /** Path to open when the notification is tapped. */
  url: string;
  /** Label for the notification's snooze action button. */
  snoozeLabel: string;
  /** Lets the service worker (which has no app storage) snooze for the right patient. */
  patientId: string;
}

/** Error shape thrown by web-push when the push service rejects a request. */
export interface PushError extends Error {
  statusCode?: number;
}

export type PushSender = (sub: StoredSubscription, payload: PushPayload) => Promise<void>;
