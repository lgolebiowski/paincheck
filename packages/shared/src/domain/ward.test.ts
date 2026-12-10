import { describe, expect, it } from 'vitest';
import type { Dose, PatientOverview, Reading } from './types';
import { averageResponseMin, sortWard, wardRow } from './ward';

const MIN = 60_000;
const NOW = 12 * 60 * MIN;
const r = (id: string, atMin: number, level: number): Reading => ({ id, at: atMin * MIN, level });
const d = (id: string, atMin: number): Dose => ({ id, at: atMin * MIN, drug: 'P', by: '1' });
const patient = (displayId: string, readings: Reading[] = [], doses: Dose[] = []): PatientOverview => ({
  id: displayId, displayId, createdAt: 0,
  ...(readings.length ? { latestReading: readings[readings.length - 1] } : {}),
  ...(doses.length ? { lastDose: doses[doses.length - 1] } : {}),
  recent: { readings, doses },
});

describe('wardRow', () => {
  it('no readings yet', () => {
    expect(wardRow(patient('A'), NOW).status).toBe('noReadings');
  });

  it('comfortable at 3 or below, even without a dose', () => {
    expect(wardRow(patient('A', [r('r', 700, 3)]), NOW).status).toBe('comfortable');
  });

  it('needs attention above 3 with no dose since, and says how long they have waited', () => {
    expect(wardRow(patient('A', [r('r', 702, 7)], [d('d', 600)]), NOW)).toMatchObject({ status: 'attention', waitingMin: 18 });
  });

  it('medicated once a dose follows the reading, with the response time', () => {
    expect(wardRow(patient('A', [r('r', 690, 5)], [d('d', 700)]), NOW)).toMatchObject({ status: 'medicated', responseMin: 10 });
  });
});

describe('sortWard', () => {
  it('attention first (higher pain, then longer wait), then medicated, comfortable, no readings', () => {
    const rows = [
      patient('Comfy', [r('a', 700, 2)]),
      patient('New'),
      patient('Waiting6', [r('b', 710, 6)]),
      patient('Waiting7', [r('c', 702, 7)]),
      patient('Medicated', [r('e', 690, 5)], [d('f', 700)]),
    ].map((p) => wardRow(p, NOW));
    expect(sortWard(rows).map((x) => x.patient.displayId)).toEqual(['Waiting7', 'Waiting6', 'Medicated', 'Comfy', 'New']);
  });

  it('breaks ties by displayId, numbers as numbers', () => {
    const rows = ['Patient 10', 'Patient 2'].map((n) => wardRow(patient(n), NOW));
    expect(sortWard(rows).map((x) => x.patient.displayId)).toEqual(['Patient 2', 'Patient 10']);
  });
});

describe('averageResponseMin', () => {
  it('averages answered high readings since the given time; ignores low, unanswered, late and earlier ones', () => {
    const since = 6 * 60;
    const a = patient('A', [r('r1', 400, 7), r('r2', 500, 2), r('r3', 600, 8)], [d('d1', 410), d('d3', 620)]);
    const b = patient('B', [r('r4', 300, 9), r('r5', 650, 6)], [d('d4', 310), d('d5', 800)]);
    // A: 10 and 20 min; r2 is low; B: r4 is before `since`, r5 answered after 150 min (outside the 60 min window).
    expect(averageResponseMin([a, b], since * MIN)).toBe(15);
  });

  it('is null when nothing was answered', () => {
    expect(averageResponseMin([patient('A', [r('r', 700, 8)])], 0)).toBeNull();
  });
});
