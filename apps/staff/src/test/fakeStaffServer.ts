import { ApiError } from '@paincheck/shared/api/http';
import { INVITE_ALPHABET, INVITE_CODE_LENGTH } from '@paincheck/shared/domain/invite';
import type { Invite, Patient, PatientData, PatientOverview } from '@paincheck/shared/domain/types';
import { parseVisit, type VisitInput } from '@paincheck/shared/domain/visit';
import type { StaffApi } from '../api/client';

/** In-memory stand-in for the staff API: checks the key like the server does, with switches for offline and "staff access off". */
export function createFakeStaffServer(key = 'right-key') {
  const patients: Patient[] = [];
  const invites: Invite[] = [];
  const histories = new Map<string, PatientData>();
  /** Every visit logged, as sent (for assertions). */
  const visits: VisitInput[] = [];
  const state = { key, offline: false, disabled: false };
  let clock = Date.UTC(2026, 11, 2, 9, 0);
  let n = 0;

  const check = (given: string) => {
    if (state.offline) throw new TypeError('Failed to fetch');
    if (state.disabled) throw new ApiError(503, 'staff access is not configured');
    if (given !== state.key) throw new ApiError(401, 'missing or invalid staff key');
  };

  const newInvite = (patientId: string): Invite => {
    // Distinct, well-formed codes: successive slices of the real alphabet.
    const start = invites.length % (INVITE_ALPHABET.length - INVITE_CODE_LENGTH);
    const invite = { code: INVITE_ALPHABET.slice(start, start + INVITE_CODE_LENGTH), patientId, expiresAt: clock + 24 * 3_600_000 };
    invites.push(invite);
    return invite;
  };

  return {
    state,
    patients,
    invites,
    visits,
    /** Patients as the management app would add them: a displayId, or the fields to set. Returns their ids. */
    seed(...items: (string | { displayId: string; description?: string; bed?: string })[]): string[] {
      return items.map((item) => {
        const fields = typeof item === 'string' ? { displayId: item } : item;
        const id = `seed-${++n}`;
        patients.push({ id, createdAt: (clock += 60_000), ...fields });
        return id;
      });
    },
    /** As if the patient's phone joined. */
    link(id: string) {
      const p = patients.find((x) => x.id === id)!;
      p.linkedAt = (clock += 60_000);
    },
    setHistory(id: string, data: PatientData) {
      histories.set(id, data);
    },
    createApi(given: string): StaffApi {
      return {
        async listPatients() {
          check(given);
          // Like the server: latest reading and dose, plus the last 24 hours (here: everything, tests use recent times).
          return patients.map((p): PatientOverview => {
            const data = histories.get(p.id) ?? { readings: [], doses: [] };
            const latestReading = data.readings.at(-1);
            const lastDose = data.doses.at(-1);
            return { ...p, ...(latestReading ? { latestReading } : {}), ...(lastDose ? { lastDose } : {}), recent: structuredClone(data) };
          });
        },
        async getHistory(id) {
          check(given);
          const p = patients.find((x) => x.id === id);
          if (!p) throw new ApiError(404, 'no such patient');
          return { patient: p, data: structuredClone(histories.get(id) ?? { readings: [], doses: [] }) };
        },
        async logVisit(id, input) {
          // Like the server: validated, stamped now; pain → reading, medication → dose, otherwise the visit itself.
          check(given);
          if (!patients.some((x) => x.id === id)) throw new ApiError(404, 'no such patient');
          const v = parseVisit(input);
          if (!v) throw new ApiError(400, 'invalid visit');
          const data = histories.get(id) ?? { readings: [], doses: [] };
          const at = Date.now();
          const upsert = <T extends { id: string }>(list: T[], x: T) => [...list.filter((i) => i.id !== x.id), x];
          if (v.pain !== undefined) data.readings = upsert(data.readings, { id: `${v.id}-pain`, at, level: v.pain, by: v.by });
          if (v.medication) data.doses = upsert(data.doses, { id: v.id, at, by: v.by, ...v.medication, ...(v.note ? { note: v.note } : {}) });
          else data.visits = upsert(data.visits ?? [], { id: v.id, at, by: v.by, ...(v.note ? { note: v.note } : {}) });
          histories.set(id, data);
          visits.push(v);
          return { id: v.id, at };
        },
        async invitePatient(id) {
          check(given);
          const p = patients.find((x) => x.id === id);
          if (!p) throw new ApiError(404, 'no such patient');
          return { patient: p, invite: newInvite(p.id) };
        },
      };
    },
  };
}
