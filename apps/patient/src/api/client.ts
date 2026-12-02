import { ApiError, createCall, type FetchLike } from '@paincheck/shared/api/http';
import type { Dose, PatientData, Reading } from '@paincheck/shared/domain/types';

export interface Api {
  getData(): Promise<PatientData>;
  postReading(r: Reading): Promise<void>;
  postDose(d: Dose): Promise<void>;
  putData(data: PatientData): Promise<void>;
  pushKey(): Promise<string>;
  subscribe(subscription: unknown, lang: string): Promise<void>;
  unsubscribe(endpoint: string): Promise<void>;
  testPush(): Promise<number>;
}

/**
 * Typed calls to the backend. Every call carries this phone's patient id.
 * `onUnknownPatient` runs when the server answers 401: it no longer knows this phone's patient id
 * (e.g. an id made up by an older version of the app), so the phone has to join again.
 */
export function createApi(patientId: string, fetchImpl: FetchLike = (i, init) => fetch(i, init), onUnknownPatient?: () => void): Api {
  const watched: FetchLike = async (input, init) => {
    const res = await fetchImpl(input, init);
    if (res.status === 401) onUnknownPatient?.();
    return res;
  };
  const call = createCall({ 'x-patient-id': patientId }, watched);

  return {
    getData: () => call('GET', '/api/data') as Promise<PatientData>,
    postReading: async (r) => void (await call('POST', '/api/readings', r)),
    postDose: async (d) => void (await call('POST', '/api/doses', d)),
    putData: async (data) => void (await call('PUT', '/api/data', data)),
    pushKey: async () => ((await call('GET', '/api/push/key')) as { publicKey: string }).publicKey,
    subscribe: async (subscription, lang) => void (await call('POST', '/api/push/subscribe', { subscription, lang })),
    unsubscribe: async (endpoint) => void (await call('POST', '/api/push/unsubscribe', { endpoint })),
    testPush: async () => ((await call('POST', '/api/push/test')) as { sent: number }).sent,
  };
}

/** Swaps a staff invite code for this phone's patient id. Resolves null if the code is unknown, used or expired. */
export async function joinWithCode(code: string, fetchImpl?: FetchLike): Promise<string | null> {
  try {
    return ((await createCall({}, fetchImpl)('POST', '/api/join', { code })) as { patientId: string }).patientId;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}
