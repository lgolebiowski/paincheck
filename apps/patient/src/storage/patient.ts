const KEY = 'painApp.patientId';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * This app instance's identity: a random, unguessable ID created on first use and kept in localStorage.
 * The server treats it as the key to the patient's data, so it is only ever sent in the `x-patient-id` header.
 */
export function getPatientId(storage: Storage = window.localStorage, generate: () => string = () => crypto.randomUUID()): string {
  try {
    const existing = storage.getItem(KEY);
    if (existing && UUID.test(existing)) return existing;
  } catch {
    // Storage unavailable: fall through and use an in-memory identity for this session.
  }
  const id = generate();
  try {
    storage.setItem(KEY, id);
  } catch {
    // ignore
  }
  return id;
}
