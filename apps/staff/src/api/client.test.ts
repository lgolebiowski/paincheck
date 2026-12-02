import { ApiError } from '@paincheck/shared/api/http';
import { describe, expect, it, vi } from 'vitest';
import { createStaffApi } from './client';

const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('staff api client', () => {
  it('sends the staff key and calls the staff routes', async () => {
    const patient = { id: 'p1', label: 'Bed 1', createdAt: 1 };
    const f = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>(async (_path, init) => (init?.method === 'GET' ? ok({ patients: [patient] }) : ok(patient, 201)));
    const api = createStaffApi('k', f);
    expect(await api.listPatients()).toEqual([patient]);
    expect(await api.addPatient('Bed 1')).toEqual(patient);
    expect(f.mock.calls.map(([path, init]) => [init?.method, path, init?.body])).toEqual([
      ['GET', '/api/staff/patients', undefined],
      ['POST', '/api/staff/patients', JSON.stringify({ label: 'Bed 1' })],
    ]);
    for (const [, init] of f.mock.calls) expect((init?.headers as Record<string, string>)['x-staff-key']).toBe('k');
  });

  it('throws ApiError with the status when the key is refused', async () => {
    const api = createStaffApi('wrong', async () => ok({ error: 'x' }, 401));
    await expect(api.listPatients()).rejects.toEqual(expect.objectContaining({ status: 401 }));
    await expect(api.listPatients()).rejects.toBeInstanceOf(ApiError);
  });
});
