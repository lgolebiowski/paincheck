import type { ReminderService } from './reminders';
import type { Repo } from './repo';
import type { VisitInput } from '@paincheck/shared/domain/visit';
import type { Dose, PatientData, Reading } from './types';

/** A reading older than this does not cancel a pending reminder (e.g. an offline reading synced hours later). */
const FRESH_READING_MS = 5 * 60_000;

/** Stores a patient's readings and doses and keeps their reminders consistent with them. */
export class RecordsService {
  constructor(
    private readonly repo: Repo,
    private readonly reminders: ReminderService,
    private readonly now: () => number = Date.now,
  ) {}

  getData(patientId: string): Promise<PatientData> {
    return this.repo.getData(patientId);
  }

  /** Stores the reading; a fresh one means the patient answered, so pending reminders are cancelled. */
  async recordReading(patientId: string, reading: Reading): Promise<{ cancelled: number }> {
    await this.repo.putReading(patientId, reading);
    const fresh = reading.at >= this.now() - FRESH_READING_MS;
    return { cancelled: fresh ? await this.reminders.cancelAll(patientId) : 0 };
  }

  /** Stores the dose and schedules its reminder. Retrying the same dose id does not schedule a second reminder. */
  async recordDose(patientId: string, dose: Dose): Promise<{ reminderDueAt: number | null }> {
    await this.repo.putDose(patientId, dose);
    const r = await this.reminders.scheduleForDose(patientId, dose.drug, dose.at, `dose-${dose.id}`);
    return { reminderDueAt: r?.dueAt ?? null };
  }

  /**
   * Stores a staff visit at the current time: the pain the patient reported (as a reading, which cancels pending
   * reminders), then the medication given (as a dose, which schedules the next reminder), or, if none was given, the visit
   * itself. Ids derive from the visit id, so a retried save changes nothing.
   */
  async recordVisit(patientId: string, v: VisitInput): Promise<{ id: string; at: number }> {
    const at = this.now();
    if (v.pain !== undefined) await this.recordReading(patientId, { id: `${v.id}-pain`, at, level: v.pain, by: v.by });
    if (v.medication) {
      const { drug, name, amount, unit, route } = v.medication;
      await this.recordDose(patientId, { id: v.id, at, drug, by: v.by, amount, unit, route, ...(name ? { name } : {}), ...(v.note ? { note: v.note } : {}) });
    } else {
      await this.repo.putVisit(patientId, { id: v.id, at, by: v.by, ...(v.note ? { note: v.note } : {}) });
    }
    return { id: v.id, at };
  }

  replaceData(patientId: string, data: PatientData): Promise<void> {
    return this.repo.replaceData(patientId, data);
  }
}
