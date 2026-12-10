import { displayIdKey } from '@paincheck/shared/domain/patient';
import type { DbStore } from './db';
import type { Dose, Invite, Patient, PatientData, PendingReminder, Reading, StoredSubscription, VisitNote } from './types';

/**
 * Per-patient storage. Every method is scoped by `patientId`, so one patient can never read or affect another's data.
 * The exceptions are the staff list of patients and invite codes, which only staff routes and joining use.
 * Implemented by a JSON file (local) and DynamoDB (AWS).
 */
export interface Repo {
  /** Adds a patient. Atomically refuses (returns false) if another patient has the same displayId (see `displayIdKey`). */
  putPatient(p: Patient): Promise<boolean>;
  /** Removes the patient and everything stored for them. Returns false if there was no such patient. */
  deletePatient(id: string): Promise<boolean>;
  /** Every patient staff have added, in no particular order. */
  listPatients(): Promise<Patient[]>;
  /** The patient, if staff added them. */
  getPatient(id: string): Promise<Patient | null>;
  /** Records that a phone joined as this patient. */
  markLinked(id: string, at: number): Promise<void>;
  putInvite(invite: Invite): Promise<void>;
  /**
   * Atomically uses up an invite code. Returns its patient id only to the one caller that claimed it before it expired;
   * otherwise null. A used code is gone.
   */
  claimInvite(code: string, now: number): Promise<string | null>;
  listSubscriptions(patientId: string): Promise<StoredSubscription[]>;
  putSubscription(patientId: string, sub: StoredSubscription): Promise<void>;
  deleteSubscription(patientId: string, endpoint: string): Promise<void>;
  putReminder(patientId: string, r: PendingReminder): Promise<void>;
  getReminder(patientId: string, id: string): Promise<PendingReminder | null>;
  /** Atomically removes a reminder. Returns true only for the caller that actually removed it. */
  deleteReminder(patientId: string, id: string): Promise<boolean>;
  /** Removes all of the patient's pending reminders, returning how many there were. */
  deleteAllReminders(patientId: string): Promise<number>;
  /** Idempotent: writing the same reading id again changes nothing. */
  putReading(patientId: string, r: Reading): Promise<void>;
  putDose(patientId: string, d: Dose): Promise<void>;
  /** Idempotent: writing the same visit id again changes nothing. */
  putVisit(patientId: string, v: VisitNote): Promise<void>;
  /** Readings, doses and (when there are any) visits without medication, ordered by time. */
  getData(patientId: string): Promise<PatientData>;
  /** Replaces all of the patient's readings and doses. */
  replaceData(patientId: string, data: PatientData): Promise<void>;
}

const byAt = <T extends { at: number; id: string }>(a: T, b: T) => a.at - b.at || a.id.localeCompare(b.id);

/** Repo over the JSON-file DbStore (also used in memory for tests). */
export function createFileRepo(store: DbStore): Repo & { listAllReminders(): { patientId: string; reminder: PendingReminder }[] } {
  const upsert = <T extends { id: string }>(list: T[], item: T): T[] => [...list.filter((x) => x.id !== item.id), item];
  return {
    async putPatient(p) {
      const key = displayIdKey(p.displayId);
      if (Object.values(store.get().patients).some((rec) => rec.profile && displayIdKey(rec.profile.displayId) === key)) return false;
      store.patient(p.id).profile = p;
      store.save();
      return true;
    },
    async deletePatient(id) {
      const db = store.get();
      if (!db.patients[id]?.profile) return false;
      delete db.patients[id];
      for (const [code, invite] of Object.entries(db.invites)) if (invite.patientId === id) delete db.invites[code];
      store.save();
      return true;
    },
    async listPatients() {
      return Object.values(store.get().patients).flatMap((rec) => (rec.profile ? [rec.profile] : []));
    },
    async getPatient(id) {
      // Read without store.patient(), which would create an empty record for an unknown id.
      return store.get().patients[id]?.profile ?? null;
    },
    async markLinked(id, at) {
      const profile = store.get().patients[id]?.profile;
      if (!profile) return;
      profile.linkedAt = at;
      store.save();
    },
    async putInvite(invite) {
      store.get().invites[invite.code] = invite;
      store.save();
    },
    async claimInvite(code, now) {
      const invites = store.get().invites;
      const invite = invites[code];
      if (!invite) return null;
      delete invites[code];
      store.save();
      return invite.expiresAt > now ? invite.patientId : null;
    },
    async listSubscriptions(p) {
      return [...store.patient(p).subscriptions];
    },
    async putSubscription(p, sub) {
      const rec = store.patient(p);
      rec.subscriptions = [...rec.subscriptions.filter((s) => s.endpoint !== sub.endpoint), sub];
      store.save();
    },
    async deleteSubscription(p, endpoint) {
      const rec = store.patient(p);
      rec.subscriptions = rec.subscriptions.filter((s) => s.endpoint !== endpoint);
      store.save();
    },
    async putReminder(p, r) {
      const rec = store.patient(p);
      rec.reminders = upsert(rec.reminders, r);
      store.save();
    },
    async getReminder(p, id) {
      return store.patient(p).reminders.find((r) => r.id === id) ?? null;
    },
    async deleteReminder(p, id) {
      const rec = store.patient(p);
      const had = rec.reminders.some((r) => r.id === id);
      rec.reminders = rec.reminders.filter((r) => r.id !== id);
      if (had) store.save();
      return had;
    },
    async deleteAllReminders(p) {
      const rec = store.patient(p);
      const n = rec.reminders.length;
      rec.reminders = [];
      store.save();
      return n;
    },
    async putReading(p, r) {
      const rec = store.patient(p);
      rec.readings = upsert(rec.readings, r);
      store.save();
    },
    async putDose(p, d) {
      const rec = store.patient(p);
      rec.doses = upsert(rec.doses, d);
      store.save();
    },
    async putVisit(p, v) {
      const rec = store.patient(p);
      rec.visits = upsert(rec.visits ?? [], v);
      store.save();
    },
    async getData(p) {
      const rec = store.patient(p);
      const visits = [...(rec.visits ?? [])].sort(byAt);
      return { readings: [...rec.readings].sort(byAt), doses: [...rec.doses].sort(byAt), ...(visits.length ? { visits } : {}) };
    },
    async replaceData(p, data) {
      const rec = store.patient(p);
      rec.readings = [...data.readings].sort(byAt);
      rec.doses = [...data.doses].sort(byAt);
      store.save();
    },
    listAllReminders() {
      return Object.entries(store.get().patients).flatMap(([patientId, rec]) => rec.reminders.map((reminder) => ({ patientId, reminder })));
    },
  };
}
