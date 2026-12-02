import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Db, PatientRecord } from './types';

export interface DbStore {
  get(): Db;
  /** The patient's record, created empty on first use. */
  patient(id: string): PatientRecord;
  save(): void;
}

const emptyRecord = (): PatientRecord => ({ subscriptions: [], reminders: [], readings: [], doses: [] });

/** In-memory object persisted atomically to a JSON file. Pass null path for memory-only (tests). */
export function createDbStore(path: string | null): DbStore {
  let db: Db = { patients: {}, invites: {} };
  if (path) {
    try {
      const parsed = JSON.parse(readFileSync(path, 'utf8')) as Partial<Db>;
      if (parsed.patients && typeof parsed.patients === 'object') {
        db = { patients: parsed.patients, invites: parsed.invites && typeof parsed.invites === 'object' ? parsed.invites : {} };
        // Patients saved before displayId replaced the bed/room `label`.
        for (const rec of Object.values(db.patients)) {
          const old = rec.profile as (typeof rec.profile & { label?: string }) | undefined;
          if (old && !old.displayId && old.label) {
            old.displayId = old.label;
            delete old.label;
          }
        }
      }
    } catch {
      // Missing, corrupt or pre-isolation file: start empty.
    }
  }
  return {
    get: () => db,
    patient(id) {
      return (db.patients[id] ??= emptyRecord());
    },
    save() {
      if (!path) return;
      mkdirSync(dirname(path), { recursive: true });
      const tmp = `${path}.tmp`;
      writeFileSync(tmp, JSON.stringify(db, null, 2));
      renameSync(tmp, path);
    },
  };
}
