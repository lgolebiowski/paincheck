import { describe, expect, it, vi } from 'vitest';
import { ApiError, createCall } from './http';

describe('createCall', () => {
  it('adds the given headers, and a JSON content type only when there is a body', async () => {
    const f = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify({ a: 1 }), { status: 200 }));
    const call = createCall({ 'x-test': 'v' }, f);
    expect(await call('GET', '/api/x')).toEqual({ a: 1 });
    await call('POST', '/api/y', { b: 2 });
    expect(f.mock.calls[0]![1]).toEqual({ method: 'GET', headers: { 'x-test': 'v' }, body: undefined });
    expect(f.mock.calls[1]![1]).toEqual({ method: 'POST', headers: { 'x-test': 'v', 'content-type': 'application/json' }, body: '{"b":2}' });
  });

  it('resolves 204 with undefined and throws ApiError for other failures', async () => {
    expect(await createCall({}, async () => new Response(null, { status: 204 }))('POST', '/api/z')).toBeUndefined();
    const failing = createCall({}, async () => new Response('{}', { status: 503 }));
    await expect(failing('GET', '/api/z')).rejects.toBeInstanceOf(ApiError);
    await expect(failing('GET', '/api/z')).rejects.toMatchObject({ status: 503 });
  });
});
