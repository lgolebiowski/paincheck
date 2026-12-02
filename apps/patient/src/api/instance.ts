import { forgetPatientId, readPatientId } from '../storage/patient';
import { createApi } from './client';

/** This phone's patient id; null until the phone has joined with a staff invite code. */
export const patientId = readPatientId();

/** The app-wide API client, bound to this phone's patient id. If the server stops recognising the id, the phone is unlinked. */
export const api = createApi(patientId ?? '', undefined, () => {
  forgetPatientId();
  window.location.replace('/join');
});
