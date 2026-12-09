import request from 'supertest';
import { createApp } from './app';
import { createDbStore } from './db';
import { PatientsService } from './patients';
import { RecordsService } from './records';
import { createFileRepo } from './repo';
import { ReminderService } from './reminders';
import type { Patient } from './types';

export const STAFF_KEY = 'test-staff-key-0123456789';
export const ADMIN_KEY = 'test-admin-key-9876543210';
export const NOW = 10_000_000;
export const staff = { 'x-staff-key': STAFF_KEY };
export const admin = { 'x-admin-key': ADMIN_KEY };
export const asPatient = (id: string) => ({ 'x-patient-id': id });

/** The local server over an in-memory store, with a controllable clock. Pass null to leave a key unconfigured. */
export function setupApp({ staffKey = STAFF_KEY, adminKey = ADMIN_KEY }: { staffKey?: string | null; adminKey?: string | null } = {}) {
  let t = NOW;
  const repo = createFileRepo(createDbStore(null));
  const reminders = new ReminderService({ repo, send: async () => {}, dispatch: async () => {}, now: () => t });
  const app = createApp({
    reminders, records: new RecordsService(repo, reminders, () => t), patients: new PatientsService(repo, () => t),
    getStaffKey: async () => staffKey, getAdminKey: async () => adminKey,
  }, 'PUBKEY', () => t);
  /** Adds a patient through the management API. */
  const addPatient = async (displayId: string, description?: string, bed?: string): Promise<Patient> =>
    (await request(app).post('/api/admin/patients').set(admin).send({ displayId, description, bed }).expect(201)).body as Patient;
  /** Adds a patient and links a phone to it, as the staff and patient apps do. */
  const addLinkedPatient = async (displayId: string): Promise<Patient> => {
    const p = await addPatient(displayId);
    const { invite } = (await request(app).post(`/api/staff/patients/${p.id}/invite`).set(staff).expect(201)).body as { invite: { code: string } };
    await request(app).post('/api/join').send({ code: invite.code }).expect(200);
    return p;
  };
  return { app, repo, reminders, addPatient, addLinkedPatient, advance: (ms: number) => (t += ms) };
}
