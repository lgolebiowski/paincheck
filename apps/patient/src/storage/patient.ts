const KEY = 'painApp.patientId';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * This phone's patient id, or null if the phone isn't linked yet. Staff create the patient; the phone gets the id by
 * joining with their invite code (see `Join`). The server treats it as the key to the patient's data, so it is only
 * ever sent in the `x-patient-id` header.
 */
export function readPatientId(storage: Storage = window.localStorage): string | null {
  try {
    const id = storage.getItem(KEY);
    return id && UUID.test(id) ? id : null;
  } catch {
    return null;
  }
}

export function savePatientId(id: string, storage: Storage = window.localStorage): void {
  if (!UUID.test(id)) throw new Error('Not a patient id');
  storage.setItem(KEY, id);
}

/** Unlinks this phone (e.g. the server no longer knows the id). */
export function forgetPatientId(storage: Storage = window.localStorage): void {
  try { storage.removeItem(KEY); } catch { /* ignore */ }
}
