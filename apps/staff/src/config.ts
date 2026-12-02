/**
 * Where the patient app lives, for invite links and QR codes. Set VITE_PATIENT_APP_URL at build time; otherwise
 * (local development) it is the patient dev server on the same host as this page, port 5173. Opening the staff app
 * by the machine's network address (e.g. http://192.168.1.20:5174) then gives QR codes a phone on the same network can open.
 */
export function patientAppUrl(env: ImportMetaEnv = import.meta.env, location: Pick<Location, 'protocol' | 'hostname'> = window.location): string {
  return (env.VITE_PATIENT_APP_URL ?? `${location.protocol}//${location.hostname}:5173`).replace(/\/+$/, '');
}
