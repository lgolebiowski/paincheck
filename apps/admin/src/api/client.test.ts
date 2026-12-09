import { ApiError } from '@paincheck/shared/api/http';
import { describe, expect, it, vi } from 'vitest';
import { createAdminApi } from './client';

const res = (body: unknown, status = 200) => new Response(body === undefined ? null : JSON.stringify(body), { status });

describe('management api client', () => {
  it('sends the admin key and calls the management routes', async () => {
    const patient = { id: 'p1', displayId: 'Bed 1', createdAt: 1 };
    const f = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>(async (_path, init) =>
      init?.method === 'GET' ? res({ patients: [patient] }) : init?.method === 'POST' ? res(patient, 201) : res(undefined, 204));
    const api = createAdminApi('k', f);
    expect(await api.listPatients()).toEqual([patient]);
    expect(await api.addPatient({ displayId: 'Bed 1', description: 'note' })).toEqual(patient);
    await api.deletePatient('p1');
    expect(f.mock.calls.map(([path, init]) => [init?.method, path, init?.body])).toEqual([
      ['GET', '/api/admin/patients', undefined],
      ['POST', '/api/admin/patients', JSON.stringify({ displayId: 'Bed 1', description: 'note' })],
      ['DELETE', '/api/admin/patients/p1', undefined],
    ]);
    for (const [, init] of f.mock.calls) expect((init?.headers as Record<string, string>)['x-admin-key']).toBe('k');
  });

  it('throws ApiError with the status, e.g. 409 for a duplicate displayId', async () => {
    const api = createAdminApi('k', async () => res({ error: 'x' }, 409));
    await expect(api.addPatient({ displayId: 'Bed 1' })).rejects.toBeInstanceOf(ApiError);
    await expect(api.addPatient({ displayId: 'Bed 1' })).rejects.toMatchObject({ status: 409 });
  });
});
