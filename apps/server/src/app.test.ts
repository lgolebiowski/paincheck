// @vitest-environment node
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from './app';
import { createDbStore } from './db';
import { PatientsService } from './patients';
import { RecordsService } from './records';
import { createFileRepo } from './repo';
import { ReminderService } from './reminders';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const NOW = 10_000_000;

function setup() {
  const send = vi.fn(async () => {});
  const db = createDbStore(null);
  // Patient endpoints only serve patients staff added.
  for (const id of [A, B]) db.patient(id).profile = { id, label: `Bed ${id.slice(0, 1)}`, createdAt: 0 };
  const repo = createFileRepo(db);
  const reminders = new ReminderService({ repo, send, dispatch: async () => {}, now: () => NOW });
  const deps = { reminders, records: new RecordsService(repo, reminders, () => NOW), patients: new PatientsService(repo, () => NOW), getStaffKey: async () => null };
  return { app: createApp(deps, 'PUBKEY', () => NOW), send };
}
const validSub = { subscription: { endpoint: 'https://push.example/1', keys: { p256dh: 'a', auth: 'b' } }, lang: 'pl' };
const as = (id: string) => ({ 'x-patient-id': id });

describe('API', () => {
  it('serves the public key without a patient id', async () => {
    expect((await request(setup().app).get('/api/push/key')).body).toEqual({ publicKey: 'PUBKEY' });
  });

  it('rejects requests without a valid patient id', async () => {
    const { app } = setup();
    await request(app).get('/api/data').expect(401);
    await request(app).get('/api/data').set(as('not-a-uuid')).expect(401);
    // A well-formed id that staff never added (e.g. one an old app version made up) is refused too.
    await request(app).get('/api/data').set(as('33333333-3333-4333-8333-333333333333')).expect(401);
    await request(app).post('/api/readings').send({ id: 'r', at: NOW, level: 3 }).expect(401);
  });

  it('validates subscriptions', async () => {
    const { app } = setup();
    await request(app).post('/api/push/subscribe').set(as(A)).send({}).expect(400);
    await request(app).post('/api/push/subscribe').set(as(A)).send({ subscription: { ...validSub.subscription, endpoint: 'http://insecure' } }).expect(400);
    await request(app).post('/api/push/subscribe').set(as(A)).send(validSub).expect(204);
  });

  it('stores readings and returns them, validating input', async () => {
    const { app } = setup();
    await request(app).post('/api/readings').set(as(A)).send({ id: 'r1', at: NOW, level: 7 }).expect(201);
    await request(app).post('/api/readings').set(as(A)).send({ id: 'r2', at: NOW, level: 11 }).expect(400);
    await request(app).post('/api/readings').set(as(A)).send({ id: 'r3', at: NOW, level: 2.5 }).expect(400);
    await request(app).post('/api/readings').set(as(A)).send({ id: 'bad id!', at: NOW, level: 2 }).expect(400);
    await request(app).post('/api/readings').set(as(A)).send({ id: 'r4', at: NOW + 3_600_000, level: 2 }).expect(400);
    expect((await request(app).get('/api/data').set(as(A))).body.readings).toEqual([{ id: 'r1', at: NOW, level: 7 }]);
  });

  it('stores doses and schedules the reminder 30 min later', async () => {
    const { app } = setup();
    const res = await request(app).post('/api/doses').set(as(A)).send({ id: 'd1', drug: 'M', by: '214', at: NOW }).expect(201);
    expect(res.body.reminderDueAt).toBe(NOW + 30 * 60_000);
    await request(app).post('/api/doses').set(as(A)).send({ id: 'd2', drug: 'X', by: '1', at: NOW }).expect(400);
    await request(app).post('/api/doses').set(as(A)).send({ id: 'd3', drug: 'P', by: '', at: NOW }).expect(400);
    await request(app).get('/api/nope').set(as(A)).expect(404);
  });

  it('never shows one patient another patient’s records', async () => {
    const { app } = setup();
    await request(app).post('/api/readings').set(as(A)).send({ id: 'r1', at: NOW, level: 9 });
    await request(app).post('/api/doses').set(as(A)).send({ id: 'd1', drug: 'P', by: '1', at: NOW });
    expect((await request(app).get('/api/data').set(as(B))).body).toEqual({ readings: [], doses: [] });
  });

  it('a patient’s reading cancels only their own pending reminder', async () => {
    const { app } = setup();
    await request(app).post('/api/doses').set(as(A)).send({ id: 'd1', drug: 'P', by: '1', at: NOW });
    await request(app).post('/api/doses').set(as(B)).send({ id: 'd2', drug: 'P', by: '1', at: NOW });
    expect((await request(app).post('/api/readings').set(as(A)).send({ id: 'r1', at: NOW, level: 2 })).body).toEqual({ cancelled: 1 });
    expect((await request(app).post('/api/readings').set(as(B)).send({ id: 'r2', at: NOW, level: 2 })).body).toEqual({ cancelled: 1 });
  });

  it('test push goes only to the caller’s devices', async () => {
    const { app, send } = setup();
    await request(app).post('/api/push/subscribe').set(as(A)).send(validSub);
    expect((await request(app).post('/api/push/test').set(as(B))).body).toEqual({ sent: 0 });
    expect((await request(app).post('/api/push/test').set(as(A))).body).toEqual({ sent: 1 });
    expect(send).toHaveBeenCalledOnce();
  });

  it('PUT /api/data replaces the caller’s data and enforces the import limit', async () => {
    const { app } = setup();
    await request(app).put('/api/data').set(as(A)).send({ readings: [{ id: 'a', at: 5, level: 1 }], doses: [{ id: 'b', at: 6, drug: 'P', by: '9' }] }).expect(204);
    expect((await request(app).get('/api/data').set(as(A))).body.doses).toHaveLength(1);
    await request(app).put('/api/data').set(as(A)).send({ readings: [{ id: 'x', at: 5, level: 99 }], doses: [] }).expect(400);
    const many = Array.from({ length: 501 }, (_, i) => ({ id: `r${i}`, at: 1, level: 1 }));
    await request(app).put('/api/data').set(as(A)).send({ readings: many, doses: [] }).expect(400);
  });
});
