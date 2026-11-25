// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { createDbStore } from './db';
import { createFileRepo } from './repo';
import { DEFAULT_REMINDER_DELAY_MS, ReminderService, SNOOZE_MS } from './reminders';
import type { PendingReminder, PushPayload, StoredSubscription } from './types';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const sub = (n: number, lang: 'en' | 'pl' = 'en'): StoredSubscription => ({ endpoint: `https://push.example/${n}`, keys: { p256dh: 'k', auth: 'a' }, lang });

function setup(delayMs = DEFAULT_REMINDER_DELAY_MS) {
  let now = 1_000_000;
  const sent: { sub: StoredSubscription; payload: PushPayload }[] = [];
  const send = vi.fn(async (s: StoredSubscription, p: PushPayload) => void sent.push({ sub: s, payload: p }));
  const dispatched: { patientId: string; reminder: PendingReminder }[] = [];
  const sleeps: number[] = [];
  const svc = new ReminderService({
    repo: createFileRepo(createDbStore(null)), send, delayMs, now: () => now,
    dispatch: async (patientId, reminder) => void dispatched.push({ patientId, reminder }),
    sleep: async (ms) => void (sleeps.push(ms), (now += ms)),
  });
  return { svc, sent, send, dispatched, sleeps, now: () => now };
}

describe('ReminderService', () => {
  it('schedules a reminder and fires it after sleeping until due, in the subscriber language', async () => {
    const t = setup();
    await t.svc.addSubscription(A, sub(1, 'pl'));
    const r = await t.svc.scheduleForDose(A, 'M', t.now());
    expect(t.dispatched).toEqual([{ patientId: A, reminder: r }]);
    expect(await t.svc.fire(A, r!.id)).toBe(true);
    expect(t.sleeps).toEqual([DEFAULT_REMINDER_DELAY_MS]);
    expect(t.sent[0]!.payload.body).toContain('30 min od podania morfiny');
    expect(t.sent[0]!.payload.patientId).toBe(A);
  });

  it('does not send twice if fired twice (claim is atomic)', async () => {
    const t = setup();
    await t.svc.addSubscription(A, sub(1));
    const r = await t.svc.scheduleForDose(A, 'P', t.now());
    expect(await t.svc.fire(A, r!.id)).toBe(true);
    expect(await t.svc.fire(A, r!.id)).toBe(false);
    expect(t.sent).toHaveLength(1);
  });

  it('does not send a reminder cancelled before it is due', async () => {
    const t = setup();
    await t.svc.addSubscription(A, sub(1));
    const r = await t.svc.scheduleForDose(A, 'P', t.now());
    expect(await t.svc.cancelAll(A)).toBe(1);
    expect(await t.svc.fire(A, r!.id)).toBe(false);
    expect(t.sent).toHaveLength(0);
  });

  it('does not schedule for a dose whose reminder is long past', async () => {
    const t = setup();
    expect(await t.svc.scheduleForDose(A, 'P', t.now() - 3 * 60 * 60_000)).toBeNull();
    expect(t.dispatched).toHaveLength(0);
  });

  it('snooze supersedes the pending dose reminder and fires after 10 min', async () => {
    const t = setup();
    await t.svc.addSubscription(A, sub(1));
    const dose = await t.svc.scheduleForDose(A, 'P', t.now());
    const snooze = await t.svc.snooze(A);
    expect(await t.svc.fire(A, dose!.id)).toBe(false);
    expect(await t.svc.fire(A, snooze.id)).toBe(true);
    expect(t.sleeps).toEqual([SNOOZE_MS]);
    expect(t.sent).toHaveLength(1);
    expect(t.sent[0]!.payload.body).toContain('time for your pain check');
  });

  it('wording follows the configured delay (20 s is not "30 minutes")', async () => {
    const t = setup(20_000);
    await t.svc.addSubscription(A, sub(1));
    const r = await t.svc.scheduleForDose(A, 'M', t.now());
    await t.svc.fire(A, r!.id);
    expect(t.sleeps).toEqual([20_000]);
    expect(t.sent[0]!.payload.body).toBe('It’s time for your pain check after your morphine. Tap to record your pain level from 0 to 10.');
  });

  it('removes subscriptions the push service reports as gone, keeps others on other errors', async () => {
    const t = setup();
    await t.svc.addSubscription(A, sub(1));
    await t.svc.addSubscription(A, sub(2));
    t.send.mockImplementation(async (s) => {
      throw Object.assign(new Error('x'), { statusCode: s.endpoint.endsWith('/1') ? 410 : 500 });
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await t.svc.notify(A);
    t.send.mockResolvedValue(undefined);
    expect(await t.svc.notify(A)).toBe(1);
  });

  it('replaces a subscription with the same endpoint', async () => {
    const t = setup();
    await t.svc.addSubscription(A, sub(1, 'en'));
    await t.svc.addSubscription(A, sub(1, 'pl'));
    await t.svc.notify(A);
    expect(t.sent).toHaveLength(1);
    expect(t.sent[0]!.sub.lang).toBe('pl');
  });
});

describe('ReminderService patient isolation', () => {
  it("a dose for patient A notifies only A's devices", async () => {
    const t = setup();
    await t.svc.addSubscription(A, sub(1));
    await t.svc.addSubscription(B, sub(2));
    const r = await t.svc.scheduleForDose(A, 'P', t.now());
    await t.svc.fire(A, r!.id);
    expect(t.sent.map((s) => s.sub.endpoint)).toEqual(['https://push.example/1']);
  });

  it("A's reading cancels A's reminders but not B's", async () => {
    const t = setup();
    await t.svc.scheduleForDose(A, 'P', t.now());
    const rb = await t.svc.scheduleForDose(B, 'P', t.now());
    expect(await t.svc.cancelAll(A)).toBe(1);
    expect(await t.svc.fire(B, rb!.id)).toBe(true);
  });

  it("A cannot fire or snooze away B's reminder by id", async () => {
    const t = setup();
    await t.svc.addSubscription(B, sub(2));
    const rb = await t.svc.scheduleForDose(B, 'P', t.now());
    expect(await t.svc.fire(A, rb!.id)).toBe(false);
    await t.svc.snooze(A);
    expect(await t.svc.fire(B, rb!.id)).toBe(true);
    expect(t.sent).toHaveLength(1);
  });

  it('the same subscription endpoint under two patients stays separate', async () => {
    const t = setup();
    await t.svc.addSubscription(A, sub(1));
    await t.svc.removeSubscription(B, 'https://push.example/1');
    expect(await t.svc.notify(A)).toBe(1);
  });
});
