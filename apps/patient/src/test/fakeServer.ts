import { ApiError } from '@paincheck/shared/api/http';
import type { Api } from '../api/client';
import type { Dose, PatientData, Reading } from '@paincheck/shared/domain/types';

/** In-memory stand-in for the backend: one record set per patient id, with an offline switch. */
export function createFakeServer() {
  const patients = new Map<string, PatientData>();
  const state = { offline: false, rejectNext: 0, unknownPatient: false };
  const rec = (p: string): PatientData => {
    let d = patients.get(p);
    if (!d) patients.set(p, (d = { readings: [], doses: [] }));
    return d;
  };
  const guard = () => {
    if (state.offline) throw new TypeError('Failed to fetch');
    if (state.unknownPatient) throw new ApiError(401, 'missing or unknown patient id');
    if (state.rejectNext > 0) {
      state.rejectNext--;
      throw new ApiError(400, 'rejected');
    }
  };
  const upsert = <T extends { id: string }>(list: T[], x: T) => [...list.filter((i) => i.id !== x.id), x];

  const apiFor = (patientId: string): Api => ({
    async getData() { guard(); return structuredClone(rec(patientId)); },
    async postReading(r: Reading) { guard(); rec(patientId).readings = upsert(rec(patientId).readings, r); },
    async postDose(d: Dose) { guard(); rec(patientId).doses = upsert(rec(patientId).doses, d); },
    async putData(data) { guard(); patients.set(patientId, structuredClone(data)); },
    async pushKey() { return 'key'; },
    async subscribe() { guard(); },
    async unsubscribe() { guard(); },
    async testPush() { guard(); return 0; },
  });

  return { state, apiFor, data: (p: string) => rec(p) };
}
