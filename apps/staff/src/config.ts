import { createContext, useContext } from 'react';
import type { FetchLike } from '@paincheck/shared/api/http';

/** Settings a deployment provides in /config.json next to the app (there is none in local development). */
export interface RuntimeConfig {
  /** Origin of the patient app, for invite links and QR codes. */
  patientAppUrl?: string;
}

/** Reads /config.json; any problem (missing file, bad JSON, wrong shape) means no runtime settings. */
export async function loadRuntimeConfig(fetchImpl: FetchLike = (i, init) => fetch(i, init)): Promise<RuntimeConfig> {
  try {
    const res = await fetchImpl('/config.json');
    if (!res.ok) return {};
    const json: unknown = await res.json();
    const url = typeof json === 'object' && json !== null ? (json as RuntimeConfig).patientAppUrl : undefined;
    return typeof url === 'string' && /^https?:\/\//.test(url) ? { patientAppUrl: url } : {};
  } catch {
    return {};
  }
}

/**
 * Where the patient app lives, for invite links and QR codes: the deployment's /config.json, else VITE_PATIENT_APP_URL
 * at build time, else (local development) the patient dev server on the same host as this page, port 5173. Opening the
 * staff app by the machine's network address (e.g. http://192.168.1.20:5174) then gives QR codes a phone on the same
 * network can open.
 */
export function patientAppUrl(
  env: ImportMetaEnv = import.meta.env,
  location: Pick<Location, 'protocol' | 'hostname'> = window.location,
  runtime: RuntimeConfig = {},
): string {
  return (runtime.patientAppUrl ?? env.VITE_PATIENT_APP_URL ?? `${location.protocol}//${location.hostname}:5173`).replace(/\/+$/, '');
}

export const RuntimeConfigContext = createContext<RuntimeConfig>({});

export function usePatientAppUrl(): string {
  return patientAppUrl(import.meta.env, window.location, useContext(RuntimeConfigContext));
}
