// @vitest-environment node
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app';
import { createDbStore } from './db';
import { PatientsService } from './patients';
import { RecordsService } from './records';
import { createFileRepo } from './repo';
import { ReminderService } from './reminders';

const KEY = 'test-staff-key-0123456789';
const PATIENT = '11111111-1111-4111-8111-111111111111';
const NOW = 10_000_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function setup(staffKey: string | null = KEY) {
  let t = NOW;
  const repo = createFileRepo(createDbStore(null));
  const reminders = new ReminderService({ repo, send: async () => {}, dispatch: async () => {}, now: () => t });
  const app = createApp({
    reminders, records: new RecordsService(repo, reminders, () => t), patients: new PatientsService(repo, () => t), getStaffKey: async () => staffKey,
  }, 'PUBKEY', () => t);
  return { app, tick: () => (t += 1000) };
}
const staff = { 'x-staff-key': KEY };

describe('staff API', () => {
  it('is off (503) when no staff key is configured', async () => {
    const { app } = setup(null);
    await request(app).get('/api/staff/patients').set(staff).expect(503);
    await request(app).post('/api/staff/patients').set(staff).send({ label: 'Bed 1' }).expect(503);
  });

  it('requires the staff key: missing, wrong, or a patient id is rejected', async () => {
    const { app } = setup();
    await request(app).get('/api/staff/patients').expect(401);
    await request(app).get('/api/staff/patients').set({ 'x-staff-key': `${KEY}x` }).expect(401);
    await request(app).get('/api/staff/patients').set({ 'x-staff-key': '' }).expect(401);
    await request(app).get('/api/staff/patients').set({ 'x-patient-id': PATIENT }).expect(401);
    await request(app).post('/api/staff/patients').send({ label: 'Bed 1' }).expect(401);
    // Unknown staff paths are not revealed without the key.
    await request(app).get('/api/staff/nope').expect(401);
    await request(app).get('/api/staff/nope').set(staff).expect(404);
  });

  it('adds patients with a server-made id and lists them oldest first', async () => {
    const { app, tick } = setup();
    expect((await request(app).get('/api/staff/patients').set(staff).expect(200)).body).toEqual({ patients: [] });

    const first = (await request(app).post('/api/staff/patients').set(staff).send({ label: '  Bed   12 ' }).expect(201)).body;
    expect(first).toEqual({ id: expect.stringMatching(UUID), label: 'Bed 12', createdAt: NOW });
    tick();
    const second = (await request(app).post('/api/staff/patients').set(staff).send({ label: 'Room 3' }).expect(201)).body;
    expect(second.id).not.toBe(first.id);

    const list = (await request(app).get('/api/staff/patients/').set(staff).expect(200)).body.patients;
    expect(list).toEqual([first, second]);
  });

  it('rejects invalid labels and ignores any client-supplied id', async () => {
    const { app } = setup();
    for (const label of ['', '   ', 'x'.repeat(41), 'Bed‮21', 42, null]) {
      await request(app).post('/api/staff/patients').set(staff).send({ label }).expect(400);
    }
    await request(app).post('/api/staff/patients').set(staff).send({}).expect(400);
    const p = (await request(app).post('/api/staff/patients').set(staff).send({ label: 'Bed 1', id: PATIENT, createdAt: 1 }).expect(201)).body;
    expect(p.id).not.toBe(PATIENT);
    expect(p.createdAt).toBe(NOW);
  });

  it('a patient record created by patient traffic is not on the staff list', async () => {
    const { app } = setup();
    await request(app).post('/api/readings').set({ 'x-patient-id': PATIENT }).send({ id: 'r1', at: NOW, level: 4 }).expect(201);
    expect((await request(app).get('/api/staff/patients').set(staff)).body.patients).toEqual([]);
  });
});
