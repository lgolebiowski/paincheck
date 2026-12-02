import { createCall, type FetchLike } from '@paincheck/shared/api/http';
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

/** Typed calls to the backend. Every call carries this instance's patient id. */
export function createApi(patientId: string, fetchImpl?: FetchLike): Api {
  const call = createCall({ 'x-patient-id': patientId }, fetchImpl);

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
