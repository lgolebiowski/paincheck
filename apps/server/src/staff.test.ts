// @vitest-environment node
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { INVITE_TTL_MS } from '@paincheck/shared/domain/invite';
import { createApp } from './app';
import { createDbStore } from './db';
import { newInviteCode, PatientsService } from './patients';
import { RecordsService } from './records';
import { createFileRepo } from './repo';
import { ReminderService } from './reminders';

const KEY = 'test-staff-key-0123456789';
const UNKNOWN = '11111111-1111-4111-8111-111111111111';
const NOW = 10_000_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const CODE = /^[23456789ABCDEFGHJKMNPQRSTVWXYZ]{10}$/;

function setup(staffKey: string | null = KEY) {
  let t = NOW;
  const repo = createFileRepo(createDbStore(null));
  const reminders = new ReminderService({ repo, send: async () => {}, dispatch: async () => {}, now: () => t });
  const app = createApp({
    reminders, records: new RecordsService(repo, reminders, () => t), patients: new PatientsService(repo, () => t), getStaffKey: async () => staffKey,
  }, 'PUBKEY', () => t);
  return { app, advance: (ms: number) => (t += ms) };
}
const staff = { 'x-staff-key': KEY };
const asPatient = (id: string) => ({ 'x-patient-id': id });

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
    await request(app).get('/api/staff/patients').set(asPatient(UNKNOWN)).expect(401);
    await request(app).post('/api/staff/patients').send({ label: 'Bed 1' }).expect(401);
    await request(app).post(`/api/staff/patients/${UNKNOWN}/invite`).expect(401);
    // Unknown staff paths are not revealed without the key.
    await request(app).get('/api/staff/nope').expect(401);
    await request(app).get('/api/staff/nope').set(staff).expect(404);
  });

  it('adds patients with a server-made id and a first invite code, and lists them oldest first', async () => {
    const { app, advance } = setup();
    expect((await request(app).get('/api/staff/patients').set(staff).expect(200)).body).toEqual({ patients: [] });

    const first = (await request(app).post('/api/staff/patients').set(staff).send({ label: '  Bed   12 ' }).expect(201)).body;
    expect(first.patient).toEqual({ id: expect.stringMatching(UUID), label: 'Bed 12', createdAt: NOW });
    expect(first.invite).toEqual({ code: expect.stringMatching(CODE), patientId: first.patient.id, expiresAt: NOW + INVITE_TTL_MS });
    advance(1000);
    const second = (await request(app).post('/api/staff/patients').set(staff).send({ label: 'Room 3' }).expect(201)).body;
    expect(second.patient.id).not.toBe(first.patient.id);
    expect(second.invite.code).not.toBe(first.invite.code);

    const list = (await request(app).get('/api/staff/patients/').set(staff).expect(200)).body.patients;
    expect(list).toEqual([first.patient, second.patient]);
  });

  it('rejects invalid labels and ignores any client-supplied id', async () => {
    const { app } = setup();
    for (const label of ['', '   ', 'x'.repeat(41), 'Bed‮21', 42, null]) {
      await request(app).post('/api/staff/patients').set(staff).send({ label }).expect(400);
    }
    await request(app).post('/api/staff/patients').set(staff).send({}).expect(400);
    const { patient } = (await request(app).post('/api/staff/patients').set(staff).send({ label: 'Bed 1', id: UNKNOWN, createdAt: 1 }).expect(201)).body;
    expect(patient.id).not.toBe(UNKNOWN);
    expect(patient.createdAt).toBe(NOW);
  });

  it('issues a new invite code for an existing patient only', async () => {
    const { app } = setup();
    const { patient, invite } = (await request(app).post('/api/staff/patients').set(staff).send({ label: 'Bed 1' })).body;
    const again = (await request(app).post(`/api/staff/patients/${patient.id}/invite`).set(staff).expect(201)).body;
    expect(again.patient).toEqual(patient);
    expect(again.invite.code).not.toBe(invite.code);
    await request(app).post(`/api/staff/patients/${UNKNOWN}/invite`).set(staff).expect(404);
    await request(app).post('/api/staff/patients/not-a-uuid/invite').set(staff).expect(404);
  });
});

describe('joining with an invite code', () => {
  async function addPatient(app: ReturnType<typeof setup>['app']) {
    return (await request(app).post('/api/staff/patients').set(staff).send({ label: 'Bed 7' })).body as { patient: { id: string }; invite: { code: string } };
  }

  it('swaps the code (as typed: any case, with a dash) for the patient id, which then works on patient endpoints', async () => {
    const { app } = setup();
    const { patient, invite } = await addPatient(app);
    const typed = `${invite.code.slice(0, 5).toLowerCase()}-${invite.code.slice(5)}`;
    const res = await request(app).post('/api/join').send({ code: typed }).expect(200);
    expect(res.body).toEqual({ patientId: patient.id });
    await request(app).post('/api/readings').set(asPatient(patient.id)).send({ id: 'r1', at: NOW, level: 4 }).expect(201);
  });

  it('a code works once', async () => {
    const { app } = setup();
    const { invite } = await addPatient(app);
    await request(app).post('/api/join').send({ code: invite.code }).expect(200);
    await request(app).post('/api/join').send({ code: invite.code }).expect(404);
  });

  it('a code stops working when it expires', async () => {
    const { app, advance } = setup();
    const { invite } = await addPatient(app);
    advance(INVITE_TTL_MS);
    await request(app).post('/api/join').send({ code: invite.code }).expect(404);
  });

  it('unknown and malformed codes get the same answer', async () => {
    const { app } = setup();
    await addPatient(app);
    for (const code of [newInviteCode(), 'nope', '', 42]) {
      expect((await request(app).post('/api/join').send({ code }).expect(404)).body).toEqual({ error: 'invalid or expired code' });
    }
    await request(app).post('/api/join').send({}).expect(404);
  });

  it('patient endpoints refuse ids that staff never added', async () => {
    const { app } = setup();
    await request(app).post('/api/readings').set(asPatient(UNKNOWN)).send({ id: 'r1', at: NOW, level: 4 }).expect(401);
    expect((await request(app).get('/api/staff/patients').set(staff)).body.patients).toEqual([]);
  });

  it('marks the patient as linked once a phone joins, so staff can see it', async () => {
    const { app, advance } = setup();
    const { patient, invite } = await addPatient(app);
    expect((await request(app).get('/api/staff/patients').set(staff)).body.patients[0]).not.toHaveProperty('linkedAt');
    advance(5000);
    await request(app).post('/api/join').send({ code: invite.code }).expect(200);
    expect((await request(app).get('/api/staff/patients').set(staff)).body.patients).toEqual([
      expect.objectContaining({ id: patient.id, linkedAt: NOW + 5000 }),
    ]);
  });
});

describe('patient history for staff', () => {
  it('needs the staff key; a patient id does not open it', async () => {
    const { app } = setup();
    const { patient } = (await request(app).post('/api/staff/patients').set(staff).send({ label: 'Bed 1' })).body;
    await request(app).get(`/api/staff/patients/${patient.id}/history`).expect(401);
    await request(app).get(`/api/staff/patients/${patient.id}/history`).set(asPatient(patient.id)).expect(401);
  });

  it('returns the patient and only their own readings', async () => {
    const { app } = setup();
    const add = async (label: string) => (await request(app).post('/api/staff/patients').set(staff).send({ label })).body as { patient: { id: string }; invite: { code: string } };
    const a = await add('Bed 1');
    const b = await add('Bed 2');
    for (const p of [a, b]) await request(app).post('/api/join').send({ code: p.invite.code }).expect(200);
    await request(app).post('/api/readings').set(asPatient(a.patient.id)).send({ id: 'r1', at: NOW, level: 6 }).expect(201);
    await request(app).post('/api/readings').set(asPatient(b.patient.id)).send({ id: 'r2', at: NOW, level: 2 }).expect(201);

    const res = (await request(app).get(`/api/staff/patients/${a.patient.id}/history`).set(staff).expect(200)).body;
    expect(res.patient).toMatchObject({ id: a.patient.id, label: 'Bed 1' });
    expect(res.data).toEqual({ readings: [{ id: 'r1', at: NOW, level: 6 }], doses: [] });
  });

  it('404 for an unknown patient', async () => {
    const { app } = setup();
    await request(app).get(`/api/staff/patients/${UNKNOWN}/history`).set(staff).expect(404);
    await request(app).get('/api/staff/patients/nope/history').set(staff).expect(404);
  });
});
