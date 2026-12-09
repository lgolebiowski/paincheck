import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { ApiError } from '@paincheck/shared/api/http';
import { createAdminApi, type AdminApi } from '../api/client';

const KEY = 'painAdmin.key';

/** `rejected`: wrong key. `unavailable`: the server has admin access switched off. */
export type SignInResult = 'ok' | 'rejected' | 'unavailable';

interface Session {
  /** The API, bound to the signed-in admin key; null when signed out. */
  api: AdminApi | null;
  /** Checks the key with the server and keeps it on this device only if accepted. Throws if the server can't be reached. */
  signIn(key: string): Promise<SignInResult>;
  signOut(): void;
}

const Ctx = createContext<Session | null>(null);

function readKey(storage: Storage): string | null {
  try {
    return storage.getItem(KEY) || null;
  } catch {
    return null;
  }
}

/** Calls that come back 401 (e.g. the admin key was changed) sign this device out. */
function signOutOnUnauthorized(api: AdminApi, signOut: () => void): AdminApi {
  const guard = <T,>(p: Promise<T>): Promise<T> =>
    p.catch((e: unknown) => {
      if (e instanceof ApiError && e.status === 401) signOut();
      throw e;
    });
  return {
    listPatients: () => guard(api.listPatients()),
    addPatient: (input) => guard(api.addPatient(input)),
    deletePatient: (id) => guard(api.deletePatient(id)),
  };
}

export function SessionProvider({ children, createApi = createAdminApi, storage = window.localStorage }: {
  children: ReactNode;
  createApi?: (adminKey: string) => AdminApi;
  storage?: Storage;
}) {
  const [key, setKey] = useState<string | null>(() => readKey(storage));

  const signOut = useCallback(() => {
    try { storage.removeItem(KEY); } catch { /* ignore */ }
    setKey(null);
  }, [storage]);

  const signIn = useCallback(async (input: string): Promise<SignInResult> => {
    const candidate = input.trim();
    try {
      await createApi(candidate).listPatients();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return 'rejected';
      if (e instanceof ApiError && e.status === 503) return 'unavailable';
      throw e;
    }
    try { storage.setItem(KEY, candidate); } catch { /* still signed in for this session */ }
    setKey(candidate);
    return 'ok';
  }, [createApi, storage]);

  const api = useMemo(() => (key ? signOutOnUnauthorized(createApi(key), signOut) : null), [key, createApi, signOut]);
  const value = useMemo(() => ({ api, signIn, signOut }), [api, signIn, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSession must be used inside SessionProvider');
  return s;
}

/** The API for screens that are only shown while signed in. */
export function useAdminApi(): AdminApi {
  const { api } = useSession();
  if (!api) throw new Error('useAdminApi used while signed out');
  return api;
}
