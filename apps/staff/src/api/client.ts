import { createCall, type FetchLike } from '@paincheck/shared/api/http';
import type { Invite, Patient, PatientData } from '@paincheck/shared/domain/types';

/** A patient together with a fresh invite code for linking their phone. */
export interface PatientInvite { patient: Patient; invite: Invite }

export interface StaffApi {
  listPatients(): Promise<Patient[]>;
  /** Adds a patient; the response includes their first invite code. */
  addPatient(label: string): Promise<PatientInvite>;
  /** A new invite code for an existing patient (e.g. a replaced phone). */
  invitePatient(patientId: string): Promise<PatientInvite>;
  /** The patient's pain readings and doses. */
  getHistory(patientId: string): Promise<{ patient: Patient; data: PatientData }>;
}

/** Typed calls to the staff API. Every call carries the shared staff key. */
export function createStaffApi(staffKey: string, fetchImpl?: FetchLike): StaffApi {
  const call = createCall({ 'x-staff-key': staffKey }, fetchImpl);
  return {
    listPatients: async () => ((await call('GET', '/api/staff/patients')) as { patients: Patient[] }).patients,
    addPatient: async (label) => (await call('POST', '/api/staff/patients', { label })) as PatientInvite,
    invitePatient: async (id) => (await call('POST', `/api/staff/patients/${encodeURIComponent(id)}/invite`)) as PatientInvite,
    getHistory: async (id) => (await call('GET', `/api/staff/patients/${encodeURIComponent(id)}/history`)) as { patient: Patient; data: PatientData },
  };
}
