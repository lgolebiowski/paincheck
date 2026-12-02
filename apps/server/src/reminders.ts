import { randomUUID } from 'node:crypto';
import { reminderPayload } from './messages';
import type { Repo } from './repo';
import type { DrugCode, PendingReminder, PushError, PushSender, StoredSubscription } from './types';

export const DEFAULT_REMINDER_DELAY_MS = 30 * 60_000;
export const SNOOZE_MS = 10 * 60_000;
/** A reminder for a dose logged this long after it was due is not worth sending. */
const STALE_MS = 10 * 60_000;

/** Arranges for `service.fire(patientId, reminder.id)` to run (in-process locally, async Lambda self-invoke on AWS). */
export type Dispatch = (patientId: string, reminder: PendingReminder) => Promise<void>;

export interface ReminderDeps {
  repo: Repo;
  send: PushSender;
  dispatch: Dispatch;
  /** Delay between a dose and its reminder. */
  delayMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export class ReminderService {
  private readonly repo: Repo;
  private readonly send: PushSender;
  private readonly dispatch: Dispatch;
  readonly delayMs: number;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(d: ReminderDeps) {
    this.repo = d.repo;
    this.send = d.send;
    this.dispatch = d.dispatch;
    this.delayMs = d.delayMs ?? DEFAULT_REMINDER_DELAY_MS;
    this.now = d.now ?? Date.now;
    this.sleep = d.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  addSubscription(patientId: string, sub: StoredSubscription): Promise<void> {
    return this.repo.putSubscription(patientId, sub);
  }

  removeSubscription(patientId: string, endpoint: string): Promise<void> {
    return this.repo.deleteSubscription(patientId, endpoint);
  }

  /**
   * Schedules the reminder after a dose. Returns it, or null if already stale.
   * Pass `id` (derived from the dose) to make retries idempotent: the same dose never produces two reminders.
   */
  async scheduleForDose(patientId: string, drug: DrugCode, doseAt: number, id: string = randomUUID()): Promise<PendingReminder | null> {
    const dueAt = doseAt + this.delayMs;
    if (dueAt < this.now() - STALE_MS) return null;
    const r: PendingReminder = { id, dueAt, kind: 'dose', drug };
    await this.repo.putReminder(patientId, r);
    await this.dispatch(patientId, r);
    return r;
  }

  /** The patient has recorded their pain: their pending reminders are no longer needed. */
  cancelAll(patientId: string): Promise<number> {
    return this.repo.deleteAllReminders(patientId);
  }

  /** Replaces the patient's pending reminders with a single one SNOOZE_MS from now. */
  async snooze(patientId: string): Promise<PendingReminder> {
    await this.repo.deleteAllReminders(patientId);
    const r: PendingReminder = { id: randomUUID(), dueAt: this.now() + SNOOZE_MS, kind: 'snooze' };
    await this.repo.putReminder(patientId, r);
    await this.dispatch(patientId, r);
    return r;
  }

  /**
   * Waits until the reminder is due, then sends it, unless it was cancelled or snoozed meanwhile.
   * Safe to run more than once for the same id: only the caller that removes the reminder sends.
   */
  async fire(patientId: string, id: string): Promise<boolean> {
    const r = await this.repo.getReminder(patientId, id);
    if (!r) return false;
    const wait = r.dueAt - this.now();
    if (wait > 0) await this.sleep(wait);
    if (!(await this.repo.deleteReminder(patientId, id))) return false;
    await this.notify(patientId, r.drug);
    return true;
  }

  /** Immediate push to this patient's devices only. Subscriptions the push service reports as gone are removed. */
  async notify(patientId: string, drug?: DrugCode): Promise<number> {
    const subs = await this.repo.listSubscriptions(patientId);
    const gone: string[] = [];
    let ok = 0;
    await Promise.all(
      subs.map(async (s) => {
        try {
          await this.send(s, reminderPayload(patientId, s.lang, drug, this.delayMs));
          ok++;
        } catch (e) {
          const code = (e as PushError).statusCode;
          if (code === 404 || code === 410) gone.push(s.endpoint);
          else console.error('push failed', code ?? '', (e as Error).message);
        }
      }),
    );
    await Promise.all(gone.map((e) => this.repo.deleteSubscription(patientId, e)));
    return ok;
  }
}
