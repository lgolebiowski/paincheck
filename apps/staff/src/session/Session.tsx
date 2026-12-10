import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { ApiError } from '@paincheck/shared/api/http';
import { createStaffApi, type StaffApi } from '../api/client';

const KEY = 'painStaff.key';

/** `rejected`: wrong key. `unavailable`: the server has staff access switched off. */
export type SignInResult = 'ok' | 'rejected' | 'unavailable';

interface Session {
  /** The API, bound to the signed-in staff key; null when signed out. */
  api: StaffApi | null;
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

/** Calls that come back 401 (e.g. the staff key was changed) sign this device out. */
function signOutOnUnauthorized(api: StaffApi, signOut: () => void): StaffApi {
  const guard = <T,>(p: Promise<T>): Promise<T> =>
    p.catch((e: unknown) => {
      if (e instanceof ApiError && e.status === 401) signOut();
      throw e;
    });
  return {
    listPatients: () => guard(api.listPatients()),
    invitePatient: (id) => guard(api.invitePatient(id)),
    getHistory: (id) => guard(api.getHistory(id)),
    logVisit: (id, visit) => guard(api.logVisit(id, visit)),
  };
}

export function SessionProvider({ children, createApi = createStaffApi, storage = window.localStorage }: {
  children: ReactNode;
  createApi?: (staffKey: string) => StaffApi;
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
export function useStaffApi(): StaffApi {
  const { api } = useSession();
  if (!api) throw new Error('useStaffApi used while signed out');
  return api;
}
