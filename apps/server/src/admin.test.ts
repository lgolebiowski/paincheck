// @vitest-environment node
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { admin, asPatient, NOW, setupApp, staff, STAFF_KEY } from './testApp';

const UNKNOWN = '11111111-1111-4111-8111-111111111111';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('management API (/api/admin)', () => {
  it('is off (503) when no admin key is configured', async () => {
    const { app } = setupApp({ adminKey: null });
    await request(app).get('/api/admin/patients').set(admin).expect(503);
  });

  it('requires the admin key: missing, wrong, the staff key or a patient id are refused', async () => {
    const { app } = setupApp();
    await request(app).get('/api/admin/patients').expect(401);
    await request(app).get('/api/admin/patients').set({ 'x-admin-key': 'nope' }).expect(401);
    await request(app).get('/api/admin/patients').set({ 'x-admin-key': STAFF_KEY }).expect(401);
    await request(app).get('/api/admin/patients').set(staff).expect(401);
    await request(app).post('/api/admin/patients').set(asPatient(UNKNOWN)).send({ displayId: 'Bed 1' }).expect(401);
    await request(app).delete(`/api/admin/patients/${UNKNOWN}`).set(staff).expect(401);
    await request(app).get('/api/admin/nope').expect(401);
    await request(app).get('/api/admin/nope').set(admin).expect(404);
  });

  it('adds patients with a server-made id, a tidied displayId and an optional description', async () => {
    const { app, advance } = setupApp();
    const a = (await request(app).post('/api/admin/patients').set(admin).send({ displayId: '  Bed   12 ', description: ' hip  replacement ' }).expect(201)).body;
    expect(a).toEqual({ id: expect.stringMatching(UUID), displayId: 'Bed 12', description: 'hip replacement', createdAt: NOW });
    advance(1000); // the list is oldest first; same-time patients would be ordered by their random ids
    const b = (await request(app).post('/api/admin/patients').set(admin).send({ displayId: 'Room 3', description: '  ' }).expect(201)).body;
    expect(b).toEqual({ id: expect.stringMatching(UUID), displayId: 'Room 3', createdAt: NOW + 1000 });
    expect((await request(app).get('/api/admin/patients').set(admin).expect(200)).body.patients).toEqual([a, b]);
    // Staff see the same patients (with their pain overview, empty so far).
    expect((await request(app).get('/api/staff/patients').set(staff).expect(200)).body.patients).toEqual([{ ...a, recent: { readings: [], doses: [] } }, { ...b, recent: { readings: [], doses: [] } }]);
  });

  it('stores an optional bed, tidied and validated', async () => {
    const { app } = setupApp();
    const p = (await request(app).post('/api/admin/patients').set(admin).send({ displayId: 'Patient 1', bed: ' 4B ' }).expect(201)).body;
    expect(p).toMatchObject({ displayId: 'Patient 1', bed: '4B' });
    expect((await request(app).post('/api/admin/patients').set(admin).send({ displayId: 'Patient 2', bed: '  ' }).expect(201)).body).not.toHaveProperty('bed');
    await request(app).post('/api/admin/patients').set(admin).send({ displayId: 'Patient 3', bed: 'x'.repeat(21) }).expect(400);
    await request(app).post('/api/admin/patients').set(admin).send({ displayId: 'Patient 3', bed: 7 }).expect(400);
  });

  it('refuses a displayId already in use, ignoring case and spacing (409)', async () => {
    const { app, addPatient } = setupApp();
    await addPatient('Bed 12');
    await request(app).post('/api/admin/patients').set(admin).send({ displayId: 'bed  12' }).expect(409);
    await request(app).post('/api/admin/patients').set(admin).send({ displayId: 'Bed 13' }).expect(201);
  });

  it('validates input and ignores a client-supplied id', async () => {
    const { app } = setupApp();
    for (const displayId of ['', '   ', 'x'.repeat(41), 'Bed‮21', 42, null]) {
      await request(app).post('/api/admin/patients').set(admin).send({ displayId }).expect(400);
    }
    await request(app).post('/api/admin/patients').set(admin).send({ displayId: 'Bed 1', description: 'x'.repeat(201) }).expect(400);
    await request(app).post('/api/admin/patients').set(admin).send({ displayId: 'Bed 1', description: 42 }).expect(400);
    const p = (await request(app).post('/api/admin/patients').set(admin).send({ displayId: 'Bed 1', id: UNKNOWN, createdAt: 1 }).expect(201)).body;
    expect(p.id).not.toBe(UNKNOWN);
    expect(p.createdAt).toBe(NOW);
  });

  it('deleting a patient removes them and all their data, and unlinks their phone', async () => {
    const { app, repo, reminders, addLinkedPatient } = setupApp();
    const p = await addLinkedPatient('Bed 7');
    await request(app).post('/api/readings').set(asPatient(p.id)).send({ id: 'r1', at: NOW, level: 6 }).expect(201);
    await request(app).post('/api/push/subscribe').set(asPatient(p.id)).send({ subscription: { endpoint: 'https://push.example/1', keys: { p256dh: 'a', auth: 'b' } } }).expect(204);
    await reminders.scheduleForDose(p.id, 'P', NOW, 'dose-1');
    const { invite } = (await request(app).post(`/api/staff/patients/${p.id}/invite`).set(staff)).body;

    await request(app).delete(`/api/admin/patients/${p.id}`).set(admin).expect(204);

    expect((await request(app).get('/api/admin/patients').set(admin)).body.patients).toEqual([]);
    expect(await repo.getData(p.id)).toEqual({ readings: [], doses: [] });
    expect(await repo.listSubscriptions(p.id)).toEqual([]);
    expect(await repo.getReminder(p.id, 'dose-1')).toBeNull();
    // Their phone is refused (and goes back to the join screen); a code issued earlier can't link a phone any more.
    await request(app).post('/api/readings').set(asPatient(p.id)).send({ id: 'r2', at: NOW, level: 3 }).expect(401);
    await request(app).post('/api/join').send({ code: invite.code }).expect(404);
    await request(app).get(`/api/staff/patients/${p.id}/history`).set(staff).expect(404);
    // The displayId is free again.
    await request(app).post('/api/admin/patients').set(admin).send({ displayId: 'Bed 7' }).expect(201);
  });

  it('deleting an unknown patient is a 404', async () => {
    const { app } = setupApp();
    await request(app).delete(`/api/admin/patients/${UNKNOWN}`).set(admin).expect(404);
    await request(app).delete('/api/admin/patients/not-a-uuid').set(admin).expect(404);
  });
});
