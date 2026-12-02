import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@paincheck/shared/api/http';
import { createApi } from './client';

const ID = '11111111-1111-4111-8111-111111111111';
const ok = (body?: unknown, status = 200) => new Response(body === undefined ? null : JSON.stringify(body), { status });

describe('api client', () => {
  it('sends the patient id on every request', async () => {
    const f = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>(async () => ok({ readings: [], doses: [] }));
    const api = createApi(ID, f);
    await api.getData();
    await api.postReading({ id: 'r', at: 1, level: 2 });
    for (const call of f.mock.calls) expect((call[1]?.headers as Record<string, string>)['x-patient-id']).toBe(ID);
  });

  it('throws ApiError with the status on failure', async () => {
    const api = createApi(ID, async () => ok({ error: 'x' }, 400));
    await expect(api.postDose({ id: 'd', at: 1, drug: 'P', by: '1' })).rejects.toMatchObject({ status: 400 });
    await expect(api.getData()).rejects.toBeInstanceOf(ApiError);
  });
});
