import { ApiError } from '@paincheck/shared/api/http';
import { displayIdKey, parseBed, parseDescription, parseDisplayId } from '@paincheck/shared/domain/patient';
import type { Patient } from '@paincheck/shared/domain/types';
import type { AdminApi } from '../api/client';

/** In-memory stand-in for the management API: checks the key, validates and enforces unique displayIds like the server. */
export function createFakeAdminServer(key = 'admin-key') {
  const patients: Patient[] = [];
  const state = { key, offline: false, disabled: false };
  let clock = Date.UTC(2026, 11, 2, 9, 0);
  let n = 0;

  const check = (given: string) => {
    if (state.offline) throw new TypeError('Failed to fetch');
    if (state.disabled) throw new ApiError(503, 'admin access is not configured');
    if (given !== state.key) throw new ApiError(401, 'missing or invalid admin key');
  };

  return {
    state,
    patients,
    seed(...items: (string | [string, string])[]) {
      for (const item of items) {
        const [displayId, description] = typeof item === 'string' ? [item, undefined] : item;
        patients.push({ id: `seed-${++n}`, displayId, createdAt: (clock += 60_000), ...(description ? { description } : {}) });
      }
    },
    createApi(given: string): AdminApi {
      return {
        async listPatients() {
          check(given);
          return [...patients];
        },
        async addPatient(input) {
          check(given);
          const displayId = parseDisplayId(input.displayId);
          const description = parseDescription(input.description);
          const bed = parseBed(input.bed);
          if (!displayId || description === null || bed === null) throw new ApiError(400, 'invalid');
          if (patients.some((p) => displayIdKey(p.displayId) === displayIdKey(displayId))) throw new ApiError(409, 'displayId already in use');
          const p: Patient = { id: `p-${++n}`, displayId, createdAt: (clock += 60_000), ...(bed ? { bed } : {}), ...(description ? { description } : {}) };
          patients.push(p);
          return p;
        },
        async deletePatient(id) {
          check(given);
          const i = patients.findIndex((p) => p.id === id);
          if (i < 0) throw new ApiError(404, 'no such patient');
          patients.splice(i, 1);
        },
      };
    },
  };
}
