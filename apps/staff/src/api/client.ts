import { createCall, type FetchLike } from '@paincheck/shared/api/http';
import type { Patient } from '@paincheck/shared/domain/types';

export interface StaffApi {
  listPatients(): Promise<Patient[]>;
  addPatient(label: string): Promise<Patient>;
}

/** Typed calls to the staff API. Every call carries the shared staff key. */
export function createStaffApi(staffKey: string, fetchImpl?: FetchLike): StaffApi {
  const call = createCall({ 'x-staff-key': staffKey }, fetchImpl);
  return {
    listPatients: async () => ((await call('GET', '/api/staff/patients')) as { patients: Patient[] }).patients,
    addPatient: async (label) => (await call('POST', '/api/staff/patients', { label })) as Patient,
  };
}
