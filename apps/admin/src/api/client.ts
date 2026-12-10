import { createCall, type FetchLike } from '@paincheck/shared/api/http';
import type { Patient } from '@paincheck/shared/domain/types';

export interface AdminApi {
  listPatients(): Promise<Patient[]>;
  /** Fails with ApiError 409 if the displayId is already in use. */
  addPatient(input: { displayId: string; bed?: string; description?: string }): Promise<Patient>;
  /** Deletes the patient and all their data. */
  deletePatient(id: string): Promise<void>;
}

/** Typed calls to the management API. Every call carries the shared admin key. */
export function createAdminApi(adminKey: string, fetchImpl?: FetchLike): AdminApi {
  const call = createCall({ 'x-admin-key': adminKey }, fetchImpl);
  return {
    listPatients: async () => ((await call('GET', '/api/admin/patients')) as { patients: Patient[] }).patients,
    addPatient: async (input) => (await call('POST', '/api/admin/patients', input)) as Patient,
    deletePatient: async (id) => void (await call('DELETE', `/api/admin/patients/${encodeURIComponent(id)}`)),
  };
}
