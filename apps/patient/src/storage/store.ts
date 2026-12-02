import type { Api } from '../api/client';
import { ApiError } from '@paincheck/shared/api/http';
import type { PainLevel, Reading } from '@paincheck/shared/domain/types';

/**
 * The patient's side of the data: it only sends pain readings. Patients don't see their history, so nothing is
 * downloaded or kept on the phone beyond readings that haven't reached the server yet.
 */
export interface Store {
  /** Records the reading and sends it in the background; unsent readings survive going offline and reloads. */
  addReading(level: PainLevel, at?: number): void;
  /** Sends unsent readings. Safe to call at any time; failures are retried next time. */
  flush(): Promise<void>;
}

/** Stored format, shared with older versions of the app (which also queued doses). */
type OutboxEntry = { kind: 'reading'; item: Reading };

export interface StoreOptions {
  api: Api;
  patientId: string;
  storage?: Storage;
  now?: () => number;
  newId?: () => string;
}

/** Older versions kept a copy of the patient's history here; it must not stay on the phone. */
const OLD_CACHE_PREFIX = 'painApp.cache.v1:';

const isReading = (x: unknown): x is Reading => {
  const r = x as Reading;
  return typeof x === 'object' && x !== null && typeof r.id === 'string' && typeof r.at === 'number' && typeof r.level === 'number';
};
const isReadingEntry = (x: unknown): x is OutboxEntry =>
  typeof x === 'object' && x !== null && (x as OutboxEntry).kind === 'reading' && isReading((x as OutboxEntry).item);

function removeOldCaches(storage: Storage): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k?.startsWith(OLD_CACHE_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => storage.removeItem(k));
  } catch {
    // Storage unavailable: nothing to clean.
  }
}

/** Unsent readings from storage. Anything else an older version queued (e.g. doses) is dropped: patients can't send it now. */
function readOutbox(storage: Storage, key: string): OutboxEntry[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(key) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isReadingEntry) : [];
  } catch {
    return [];
  }
}

/** An outbox of readings: each is sent until the server confirms it (every reading has a client-made id, so retries are safe). */
export function createStore(o: StoreOptions): Store {
  const storage = o.storage ?? window.localStorage;
  const now = o.now ?? Date.now;
  const newId = o.newId ?? (() => crypto.randomUUID());
  const outboxKey = `painApp.outbox.v1:${o.patientId}`;

  removeOldCaches(storage);
  let outbox = readOutbox(storage, outboxKey);
  let flushing: Promise<void> | null = null;

  function persist(): void {
    try {
      storage.setItem(outboxKey, JSON.stringify(outbox));
    } catch {
      // Storage full/blocked: the reading is still sent from memory this session.
    }
  }
  persist();

  async function flushOnce(): Promise<void> {
    while (outbox.length > 0) {
      const next = outbox[0]!;
      try {
        await o.api.postReading(next.item);
      } catch (e) {
        // Rejected for good (bad request): drop it so it cannot block everything behind it. Otherwise retry later.
        // 401 is not about the reading: the phone isn't (or is no longer) linked to a patient, so keep it.
        if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 408 && e.status !== 429) {
          console.error('Dropping reading the server rejected', e);
        } else {
          return;
        }
      }
      outbox = outbox.slice(1);
      persist();
    }
  }

  function flush(): Promise<void> {
    flushing ??= flushOnce().finally(() => { flushing = null; });
    return flushing;
  }

  return {
    addReading(level, at = now()) {
      if (!Number.isInteger(level) || level < 0 || level > 10) throw new RangeError(`Invalid pain level: ${level}`);
      outbox = [...outbox, { kind: 'reading', item: { id: newId(), at, level } }];
      persist();
      void flush();
    },
    flush,
  };
}

/** Send unsent readings when the app starts, regains connectivity, or comes back to the foreground. */
export function startSync(store: Store): void {
  void store.flush();
  window.addEventListener('online', () => void store.flush());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void store.flush();
  });
}
