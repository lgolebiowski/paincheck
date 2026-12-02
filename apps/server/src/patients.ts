import { randomInt, randomUUID } from 'node:crypto';
import { INVITE_ALPHABET, INVITE_CODE_LENGTH, INVITE_TTL_MS } from '@paincheck/shared/domain/invite';
import type { Repo } from './repo';
import type { Invite, Patient, PatientData } from './types';

/** A fresh random invite code (about 49 bits). */
export function newInviteCode(): string {
  let code = '';
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) code += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)];
  return code;
}

/** The staff list of patients, and the invite codes that link a patient's phone to them. */
export class PatientsService {
  constructor(
    private readonly repo: Repo,
    private readonly now: () => number = Date.now,
    private readonly newId: () => string = randomUUID,
    private readonly newCode: () => string = newInviteCode,
  ) {}

  /** Oldest first. */
  async list(): Promise<Patient[]> {
    return (await this.repo.listPatients()).sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  }

  /** Is this a patient staff added? Only they may use the patient endpoints. */
  async exists(id: string): Promise<boolean> {
    return (await this.repo.getPatient(id)) !== null;
  }

  /** Adds a patient (the server picks the id) with a first invite code. `label` must already be validated (see `parsePatientLabel`). */
  async add(label: string): Promise<{ patient: Patient; invite: Invite }> {
    const patient: Patient = { id: this.newId(), label, createdAt: this.now() };
    await this.repo.putPatient(patient);
    return { patient, invite: await this.createInvite(patient.id) };
  }

  /** A new invite code for an existing patient (e.g. a replaced phone), or null if there is no such patient. Earlier codes keep working until used or expired. */
  async invite(patientId: string): Promise<{ patient: Patient; invite: Invite } | null> {
    const patient = await this.repo.getPatient(patientId);
    return patient ? { patient, invite: await this.createInvite(patient.id) } : null;
  }

  /** Uses up an invite code and records that a phone is now linked; returns the patient id, or null if the code is unknown, used or expired. */
  async join(code: string): Promise<string | null> {
    const id = await this.repo.claimInvite(code, this.now());
    if (id) await this.repo.markLinked(id, this.now());
    return id;
  }

  /** A patient's readings and doses for staff, or null if there is no such patient. */
  async history(patientId: string): Promise<{ patient: Patient; data: PatientData } | null> {
    const patient = await this.repo.getPatient(patientId);
    return patient ? { patient, data: await this.repo.getData(patientId) } : null;
  }

  private async createInvite(patientId: string): Promise<Invite> {
    const invite: Invite = { code: this.newCode(), patientId, expiresAt: this.now() + INVITE_TTL_MS };
    await this.repo.putInvite(invite);
    return invite;
  }
}
