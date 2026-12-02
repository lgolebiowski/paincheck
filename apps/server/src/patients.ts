import { randomUUID } from 'node:crypto';
import type { Repo } from './repo';
import type { Patient } from './types';

/** The staff list of patients. Staff add a patient; the server picks their id. */
export class PatientsService {
  constructor(
    private readonly repo: Repo,
    private readonly now: () => number = Date.now,
    private readonly newId: () => string = randomUUID,
  ) {}

  /** Oldest first. */
  async list(): Promise<Patient[]> {
    return (await this.repo.listPatients()).sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  }

  /** `label` must already be validated (see `parsePatientLabel`). */
  async add(label: string): Promise<Patient> {
    const patient: Patient = { id: this.newId(), label, createdAt: this.now() };
    await this.repo.putPatient(patient);
    return patient;
  }
}
