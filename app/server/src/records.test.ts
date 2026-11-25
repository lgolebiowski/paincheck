// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createDbStore } from './db';
import { RecordsService } from './records';
import { createFileRepo } from './repo';
import { ReminderService } from './reminders';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const NOW = 10_000_000;

function setup() {
  const repo = createFileRepo(createDbStore(null));
  const dispatched: string[] = [];
  const reminders = new ReminderService({ repo, send: async () => {}, dispatch: async (_p, r) => void dispatched.push(r.id), now: () => NOW });
  return { records: new RecordsService(repo, reminders, () => NOW), reminders, dispatched };
}

describe('RecordsService', () => {
  it('returns readings and doses ordered by time', async () => {
    const { records } = setup();
    await records.recordReading(A, { id: 'r2', at: 200, level: 3 });
    await records.recordReading(A, { id: 'r1', at: 100, level: 7 });
    expect((await records.getData(A)).readings.map((r) => r.id)).toEqual(['r1', 'r2']);
  });

  it('storing the same reading twice keeps one copy (offline retries are safe)', async () => {
    const { records } = setup();
    await records.recordReading(A, { id: 'r1', at: NOW, level: 4 });
    await records.recordReading(A, { id: 'r1', at: NOW, level: 4 });
    expect((await records.getData(A)).readings).toHaveLength(1);
  });

  it('a dose schedules one reminder, even if the dose is sent twice', async () => {
    const { records, reminders } = setup();
    const dose = { id: 'd1', at: NOW, drug: 'M' as const, by: '214' };
    const first = await records.recordDose(A, dose);
    await records.recordDose(A, dose);
    expect(first.reminderDueAt).not.toBeNull();
    expect(await reminders.cancelAll(A)).toBe(1);
  });

  it('a fresh reading cancels pending reminders; a stale (synced-late) one does not', async () => {
    const { records, reminders } = setup();
    await records.recordDose(A, { id: 'd1', at: NOW, drug: 'P', by: '1' });
    expect((await records.recordReading(A, { id: 'old', at: NOW - 3_600_000, level: 5 })).cancelled).toBe(0);
    expect((await records.recordReading(A, { id: 'new', at: NOW, level: 2 })).cancelled).toBe(1);
    expect(await reminders.cancelAll(A)).toBe(0);
  });

  it('keeps each patient’s records separate', async () => {
    const { records } = setup();
    await records.recordReading(A, { id: 'r1', at: 1, level: 9 });
    await records.recordDose(B, { id: 'd1', at: NOW, drug: 'P', by: '1' });
    expect(await records.getData(A)).toEqual({ readings: [{ id: 'r1', at: 1, level: 9 }], doses: [] });
    expect((await records.getData(B)).readings).toEqual([]);
  });

  it('replaceData swaps only that patient’s data', async () => {
    const { records } = setup();
    await records.recordReading(A, { id: 'a', at: 1, level: 1 });
    await records.recordReading(B, { id: 'b', at: 1, level: 2 });
    await records.replaceData(A, { readings: [{ id: 'n', at: 5, level: 6 }], doses: [] });
    expect((await records.getData(A)).readings.map((r) => r.id)).toEqual(['n']);
    expect((await records.getData(B)).readings.map((r) => r.id)).toEqual(['b']);
  });
});
