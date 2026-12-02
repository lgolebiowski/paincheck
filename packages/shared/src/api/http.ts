/** A non-2xx response from the Pain check API. */
export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** The part of `fetch` the API clients use, so tests can pass a fake. */
export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Sends one API request and resolves with the parsed JSON body (undefined for 204), or throws ApiError. */
export type Call = (method: string, path: string, body?: unknown) => Promise<unknown>;

/** A JSON caller that adds `headers` (e.g. the caller's credential) to every request. */
export function createCall(headers: Record<string, string>, fetchImpl: FetchLike = (i, init) => fetch(i, init)): Call {
  return async (method, path, body) => {
    const res = await fetchImpl(path, {
      method,
      headers: { ...headers, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) throw new ApiError(res.status, `${method} ${path} failed with ${res.status}`);
    return res.status === 204 ? undefined : res.json();
  };
}
