import { ApiError } from '@paincheck/shared/api/http';
import { parsePatientLabel } from '@paincheck/shared/domain/patient';
import type { Patient } from '@paincheck/shared/domain/types';
import type { StaffApi } from '../api/client';

/** In-memory stand-in for the staff API: checks the key like the server does, with switches for offline and "staff access off". */
export function createFakeStaffServer(key = 'right-key') {
  const patients: Patient[] = [];
  const state = { key, offline: false, disabled: false };
  let clock = Date.UTC(2026, 11, 2, 9, 0);
  let n = 0;

  const check = (given: string) => {
    if (state.offline) throw new TypeError('Failed to fetch');
    if (state.disabled) throw new ApiError(503, 'staff access is not configured');
    if (given !== state.key) throw new ApiError(401, 'missing or invalid staff key');
  };

  return {
    state,
    patients,
    seed(...labels: string[]) {
      for (const label of labels) patients.push({ id: `seed-${++n}`, label, createdAt: (clock += 60_000) });
    },
    createApi(given: string): StaffApi {
      return {
        async listPatients() {
          check(given);
          return [...patients];
        },
        async addPatient(label) {
          check(given);
          const clean = parsePatientLabel(label);
          if (!clean) throw new ApiError(400, 'invalid label');
          const p: Patient = { id: `p-${++n}`, label: clean, createdAt: (clock += 60_000) };
          patients.push(p);
          return p;
        },
      };
    },
  };
}
