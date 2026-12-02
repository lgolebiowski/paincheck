import { getPatientId } from '../storage/patient';
import { createApi } from './client';

/** The app-wide API client, bound to this instance's patient id. */
export const patientId = getPatientId();
export const api = createApi(patientId);
