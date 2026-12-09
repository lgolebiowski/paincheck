import { RESPONSE_WINDOW } from './history';
import { ACCEPTABLE_MAX } from './painScale';
import type { Dose, PatientOverview } from './types';

const MIN = 60_000;

/**
 * Where a patient stands, from their latest reading:
 * - attention: pain above ACCEPTABLE_MAX and no dose since;
 * - medicated: pain above ACCEPTABLE_MAX and a dose was given after it;
 * - comfortable: pain at or below ACCEPTABLE_MAX;
 * - noReadings: nothing reported yet (often: no phone linked).
 */
export type WardStatus = 'attention' | 'medicated' | 'comfortable' | 'noReadings';

export interface WardRow {
  patient: PatientOverview;
  status: WardStatus;
  /** attention: minutes since the reading. */
  waitingMin?: number;
  /** medicated: minutes from the reading to the dose. */
  responseMin?: number;
}

const firstDoseAfter = (doses: Dose[], at: number): Dose | undefined =>
  doses.filter((d) => d.at >= at).sort((a, b) => a.at - b.at)[0];

export function wardRow(p: PatientOverview, now: number): WardRow {
  const latest = p.latestReading;
  if (!latest) return { patient: p, status: 'noReadings' };
  if (latest.level <= ACCEPTABLE_MAX) return { patient: p, status: 'comfortable' };
  const dose = firstDoseAfter([...p.recent.doses, ...(p.lastDose ? [p.lastDose] : [])], latest.at);
  if (dose) return { patient: p, status: 'medicated', responseMin: Math.round((dose.at - latest.at) / MIN) };
  return { patient: p, status: 'attention', waitingMin: Math.max(0, Math.round((now - latest.at) / MIN)) };
}

const RANK: Record<WardStatus, number> = { attention: 0, medicated: 1, comfortable: 2, noReadings: 3 };

/** Who needs attention first: by status, then higher pain, then longer waiting, then displayId (numbers as numbers). */
export function sortWard(rows: WardRow[], locale = 'en'): WardRow[] {
  return [...rows].sort((a, b) =>
    RANK[a.status] - RANK[b.status]
    || (b.patient.latestReading?.level ?? -1) - (a.patient.latestReading?.level ?? -1)
    || (b.waitingMin ?? 0) - (a.waitingMin ?? 0)
    || a.patient.displayId.localeCompare(b.patient.displayId, locale, { numeric: true, sensitivity: 'base' }));
}

/**
 * Average minutes from a reading above ACCEPTABLE_MAX to the first dose within RESPONSE_WINDOW, over readings taken
 * since `since` (e.g. local midnight). Null if there were none.
 */
export function averageResponseMin(patients: PatientOverview[], since: number): number | null {
  const times: number[] = [];
  for (const p of patients) {
    for (const r of p.recent.readings) {
      if (r.at < since || r.level <= ACCEPTABLE_MAX) continue;
      const d = firstDoseAfter(p.recent.doses, r.at);
      if (d && d.at - r.at <= RESPONSE_WINDOW) times.push((d.at - r.at) / MIN);
    }
  }
  return times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null;
}
