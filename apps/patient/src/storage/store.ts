import type { Api } from '../api/client';
import { ApiError } from '@paincheck/shared/api/http';
import { sampleData } from '@paincheck/shared/domain/seed';
import type { Dose, DrugCode, PainLevel, PatientData, Reading } from '@paincheck/shared/domain/types';

export interface Store {
  getSnapshot(): PatientData;
  subscribe(listener: () => void): () => void;
  /** Records immediately and syncs in the background; unsent changes survive offline and reloads. */
  addReading(level: PainLevel, at?: number): void;
  addDose(drug: DrugCode, by: string, at?: number): void;
  /** Replaces this patient's records, on the server too, with the prototype sample data. */
  resetToSample(): Promise<void>;
  /** Sends unsent changes, then loads the server's copy. Safe to call at any time; failures are retried next time. */
  refresh(): Promise<void>;
}

type Outbox = ({ kind: 'reading'; item: Reading } | { kind: 'dose'; item: Dose })[];

export interface StoreOptions {
  api: Api;
  patientId: string;
  storage?: Storage;
  now?: () => number;
  newId?: () => string;
}

const empty = (): PatientData => ({ readings: [], doses: [] });
const byAt = <T extends { at: number; id: string }>(a: T, b: T) => a.at - b.at || a.id.localeCompare(b.id);

function read<T>(storage: Storage, key: string, ok: (x: unknown) => x is T): T | null {
  try {
    const raw = storage.getItem(key);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (ok(parsed)) return parsed;
    }
  } catch {
    // Corrupt or unavailable storage: treat as absent.
  }
  return null;
}

const isData = (x: unknown): x is PatientData => typeof x === 'object' && x !== null && Array.isArray((x as PatientData).readings) && Array.isArray((x as PatientData).doses);
const isOutbox = (x: unknown): x is Outbox => Array.isArray(x);

/**
 * Server-backed store. The server is the source of truth; a local cache makes the app usable offline,
 * and an outbox holds changes until the server confirms them (every record has a client-made id, so retries are safe).
 */
export function createStore(o: StoreOptions): Store {
  const storage = o.storage ?? window.localStorage;
  const now = o.now ?? Date.now;
  const newId = o.newId ?? (() => crypto.randomUUID());
  const cacheKey = `painApp.cache.v1:${o.patientId}`;
  const outboxKey = `painApp.outbox.v1:${o.patientId}`;

  let confirmed: PatientData = read(storage, cacheKey, isData) ?? empty();
  let outbox: Outbox = read(storage, outboxKey, isOutbox) ?? [];
  const listeners = new Set<() => void>();
  let snapshot = combine();
  let flushing: Promise<void> | null = null;

  /** Confirmed records plus changes the server has not acknowledged yet. */
  function combine(): PatientData {
    const readings = [...confirmed.readings];
    const doses = [...confirmed.doses];
    for (const e of outbox) {
      if (e.kind === 'reading' && !readings.some((r) => r.id === e.item.id)) readings.push(e.item);
      if (e.kind === 'dose' && !doses.some((d) => d.id === e.item.id)) doses.push(e.item);
    }
    return { readings: readings.sort(byAt), doses: doses.sort(byAt) };
  }

  function persist(): void {
    try {
      storage.setItem(cacheKey, JSON.stringify(confirmed));
      storage.setItem(outboxKey, JSON.stringify(outbox));
    } catch {
      // Storage full/blocked: in-memory state still works for this session.
    }
  }

  function update(): void {
    snapshot = combine();
    persist();
    listeners.forEach((l) => l());
  }

  async function flushOnce(): Promise<void> {
    while (outbox.length > 0) {
      const next = outbox[0]!;
      try {
        if (next.kind === 'reading') await o.api.postReading(next.item);
        else await o.api.postDose(next.item);
      } catch (e) {
        // Rejected for good (bad request): drop it so it cannot block everything behind it. Otherwise retry later.
        // 401 is not about the record: the phone isn't (or is no longer) linked to a patient, so keep it.
        if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 408 && e.status !== 429) {
          console.error('Dropping record the server rejected', e);
        } else {
          return;
        }
      }
      outbox = outbox.slice(1);
      confirmed = next.kind === 'reading'
        ? { ...confirmed, readings: [...confirmed.readings.filter((r) => r.id !== next.item.id), next.item] }
        : { ...confirmed, doses: [...confirmed.doses.filter((d) => d.id !== next.item.id), next.item] };
      update();
    }
  }

  function flush(): Promise<void> {
    flushing ??= flushOnce().finally(() => { flushing = null; });
    return flushing;
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    addReading(level, at = now()) {
      if (!Number.isInteger(level) || level < 0 || level > 10) throw new RangeError(`Invalid pain level: ${level}`);
      outbox = [...outbox, { kind: 'reading', item: { id: newId(), at, level } }];
      update();
      void flush();
    },
    addDose(drug, by, at = now()) {
      outbox = [...outbox, { kind: 'dose', item: { id: newId(), at, drug, by } }];
      update();
      void flush();
    },
    async resetToSample() {
      const data = sampleData();
      await o.api.putData(data);
      confirmed = data;
      outbox = [];
      update();
    },
    async refresh() {
      try {
        await flush();
        const server = await o.api.getData();
        confirmed = server;
        update();
      } catch {
        // Offline or server error: keep the cached copy and try again on the next refresh.
      }
    },
  };
}

/** Refresh when the app starts, regains connectivity, or comes back to the foreground. */
export function startSync(store: Store): void {
  void store.refresh();
  window.addEventListener('online', () => void store.refresh());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void store.refresh();
  });
}
