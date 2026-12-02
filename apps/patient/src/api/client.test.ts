import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@paincheck/shared/api/http';
import { createApi, joinWithCode } from './client';

const ID = '11111111-1111-4111-8111-111111111111';
const ok = (body?: unknown, status = 200) => new Response(body === undefined ? null : JSON.stringify(body), { status });

describe('api client', () => {
  it('offers no way to read history or record doses', () => {
    expect(Object.keys(createApi(ID)).sort()).toEqual(['postReading', 'pushKey', 'subscribe', 'testPush', 'unsubscribe']);
  });

  it('sends the patient id on every request', async () => {
    const f = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>(async () => ok({ sent: 0 }));
    const api = createApi(ID, f);
    await api.postReading({ id: 'r', at: 1, level: 2 });
    await api.testPush();
    for (const call of f.mock.calls) expect((call[1]?.headers as Record<string, string>)['x-patient-id']).toBe(ID);
  });

  it('throws ApiError with the status on failure', async () => {
    const api = createApi(ID, async () => ok({ error: 'x' }, 400));
    await expect(api.postReading({ id: 'r', at: 1, level: 2 })).rejects.toMatchObject({ status: 400 });
    await expect(api.testPush()).rejects.toBeInstanceOf(ApiError);
  });

  it('tells the app when the server no longer knows the patient (401), and only then', async () => {
    const onUnknown = vi.fn();
    const api = createApi(ID, async () => ok({ error: 'x' }, 400), onUnknown);
    await expect(api.postReading({ id: 'r', at: 1, level: 2 })).rejects.toMatchObject({ status: 400 });
    expect(onUnknown).not.toHaveBeenCalled();
    const unknown = createApi(ID, async () => ok({ error: 'x' }, 401), onUnknown);
    await expect(unknown.testPush()).rejects.toMatchObject({ status: 401 });
    expect(onUnknown).toHaveBeenCalledTimes(1);
  });

  it('joins with a code without sending any patient id', async () => {
    const f = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>(async () => ok({ patientId: ID }));
    expect(await joinWithCode('ABCDEFGHJK', f)).toBe(ID);
    const [path, init] = f.mock.calls[0]!;
    expect([init?.method, path, init?.body]).toEqual(['POST', '/api/join', JSON.stringify({ code: 'ABCDEFGHJK' })]);
    expect(init?.headers).not.toHaveProperty('x-patient-id');
    expect(await joinWithCode('ABCDEFGHJK', async () => ok({ error: 'x' }, 404))).toBeNull();
    await expect(joinWithCode('ABCDEFGHJK', async () => ok({ error: 'x' }, 500))).rejects.toMatchObject({ status: 500 });
  });
});
