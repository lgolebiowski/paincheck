// @vitest-environment node
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { INVITE_TTL_MS } from '@paincheck/shared/domain/invite';
import { newInviteCode } from './patients';
import { asPatient, NOW, setupApp, staff } from './testApp';

const UNKNOWN = '11111111-1111-4111-8111-111111111111';
const CODE = /^[23456789ABCDEFGHJKMNPQRSTVWXYZ]{10}$/;

describe('staff API', () => {
  it('is off (503) when no staff key is configured', async () => {
    const { app } = setupApp({ staffKey: null });
    await request(app).get('/api/staff/patients').set(staff).expect(503);
  });

  it('requires the staff key: missing, wrong, or a patient id is refused', async () => {
    const { app } = setupApp();
    await request(app).get('/api/staff/patients').expect(401);
    await request(app).get('/api/staff/patients').set({ 'x-staff-key': 'nope' }).expect(401);
    await request(app).get('/api/staff/patients').set({ 'x-staff-key': '' }).expect(401);
    await request(app).get('/api/staff/patients').set(asPatient(UNKNOWN)).expect(401);
    await request(app).post(`/api/staff/patients/${UNKNOWN}/invite`).expect(401);
    // Unknown staff paths are not revealed without the key.
    await request(app).get('/api/staff/nope').expect(401);
    await request(app).get('/api/staff/nope').set(staff).expect(404);
  });

  it('staff can no longer add or delete patients (management app only)', async () => {
    const { app, addPatient } = setupApp();
    const p = await addPatient('Bed 1');
    await request(app).post('/api/staff/patients').set(staff).send({ displayId: 'Bed 2' }).expect(404);
    await request(app).delete(`/api/staff/patients/${p.id}`).set(staff).expect(404);
    expect((await request(app).get('/api/staff/patients').set(staff)).body.patients).toEqual([{ ...p, recent: { readings: [], doses: [] } }]);
  });

  it('issues invite codes for an existing patient only', async () => {
    const { app, addPatient } = setupApp();
    const p = await addPatient('Bed 1');
    const first = (await request(app).post(`/api/staff/patients/${p.id}/invite`).set(staff).expect(201)).body;
    expect(first).toEqual({ patient: p, invite: { code: expect.stringMatching(CODE), patientId: p.id, expiresAt: NOW + INVITE_TTL_MS } });
    const second = (await request(app).post(`/api/staff/patients/${p.id}/invite`).set(staff).expect(201)).body;
    expect(second.invite.code).not.toBe(first.invite.code);
    await request(app).post(`/api/staff/patients/${UNKNOWN}/invite`).set(staff).expect(404);
    await request(app).post('/api/staff/patients/not-a-uuid/invite').set(staff).expect(404);
  });
});

describe('joining with an invite code', () => {
  async function invited() {
    const ctx = setupApp();
    const p = await ctx.addPatient('Bed 7');
    const { invite } = (await request(ctx.app).post(`/api/staff/patients/${p.id}/invite`).set(staff)).body as { invite: { code: string } };
    return { ...ctx, patient: p, code: invite.code };
  }

  it('swaps the code (as typed: any case, with a dash) for the patient id, which then works on patient endpoints', async () => {
    const { app, patient, code } = await invited();
    const typed = `${code.slice(0, 5).toLowerCase()}-${code.slice(5)}`;
    expect((await request(app).post('/api/join').send({ code: typed }).expect(200)).body).toEqual({ patientId: patient.id });
    await request(app).post('/api/readings').set(asPatient(patient.id)).send({ id: 'r1', at: NOW, level: 4 }).expect(201);
  });

  it('a code works once', async () => {
    const { app, code } = await invited();
    await request(app).post('/api/join').send({ code }).expect(200);
    await request(app).post('/api/join').send({ code }).expect(404);
  });

  it('a code stops working when it expires', async () => {
    const { app, code, advance } = await invited();
    advance(INVITE_TTL_MS);
    await request(app).post('/api/join').send({ code }).expect(404);
  });

  it('unknown and malformed codes get the same answer', async () => {
    const { app } = await invited();
    for (const code of [newInviteCode(), 'nope', '', 42]) {
      expect((await request(app).post('/api/join').send({ code }).expect(404)).body).toEqual({ error: 'invalid or expired code' });
    }
    await request(app).post('/api/join').send({}).expect(404);
  });

  it('patient endpoints refuse ids that were never added', async () => {
    const { app } = setupApp();
    await request(app).post('/api/readings').set(asPatient(UNKNOWN)).send({ id: 'r1', at: NOW, level: 4 }).expect(401);
  });

  it('marks the patient as linked once a phone joins, so staff can see it', async () => {
    const { app, patient, code, advance } = await invited();
    expect((await request(app).get('/api/staff/patients').set(staff)).body.patients[0]).not.toHaveProperty('linkedAt');
    advance(5000);
    await request(app).post('/api/join').send({ code }).expect(200);
    expect((await request(app).get('/api/staff/patients').set(staff)).body.patients).toEqual([expect.objectContaining({ id: patient.id, linkedAt: NOW + 5000 })]);
  });
});

describe('patient history for staff', () => {
  it('needs the staff key; a patient id does not open it', async () => {
    const { app, addPatient } = setupApp();
    const p = await addPatient('Bed 1');
    await request(app).get(`/api/staff/patients/${p.id}/history`).expect(401);
    await request(app).get(`/api/staff/patients/${p.id}/history`).set(asPatient(p.id)).expect(401);
  });

  it('returns the patient and only their own readings', async () => {
    const { app, addLinkedPatient } = setupApp();
    const a = await addLinkedPatient('Bed 1');
    const b = await addLinkedPatient('Bed 2');
    await request(app).post('/api/readings').set(asPatient(a.id)).send({ id: 'r1', at: NOW, level: 6 }).expect(201);
    await request(app).post('/api/readings').set(asPatient(b.id)).send({ id: 'r2', at: NOW, level: 2 }).expect(201);
    const res = (await request(app).get(`/api/staff/patients/${a.id}/history`).set(staff).expect(200)).body;
    expect(res.patient).toMatchObject({ id: a.id, displayId: 'Bed 1' });
    expect(res.data).toEqual({ readings: [{ id: 'r1', at: NOW, level: 6 }], doses: [] });
  });

  it('404 for an unknown patient', async () => {
    const { app } = setupApp();
    await request(app).get(`/api/staff/patients/${UNKNOWN}/history`).set(staff).expect(404);
    await request(app).get('/api/staff/patients/nope/history').set(staff).expect(404);
  });
});

describe('staff patient list (overview)', () => {
  it('gives each patient their latest reading and dose, and only the last 24 hours in full', async () => {
    const { app, repo, addLinkedPatient, advance } = setupApp();
    const p = await addLinkedPatient('Patient 1');
    const DAY = 24 * 60 * 60_000;
    await request(app).post('/api/readings').set(asPatient(p.id)).send({ id: 'old', at: NOW, level: 8 }).expect(201);
    advance(DAY + 60_000);
    const later = NOW + DAY + 60_000;
    await request(app).post('/api/readings').set(asPatient(p.id)).send({ id: 'new', at: later, level: 6 }).expect(201);
    // There is no staff dose API yet, so the dose goes straight into storage. It is older than 24 hours.
    const dose = { id: 'd1', at: NOW, drug: 'P' as const, by: '214' }; // 24 h + 1 min before the list is read
    await repo.putDose(p.id, dose);
    const list = (await request(app).get('/api/staff/patients').set(staff).expect(200)).body.patients;
    expect(list).toEqual([expect.objectContaining({
      id: p.id, latestReading: { id: 'new', at: later, level: 6 }, lastDose: dose,
      recent: { readings: [{ id: 'new', at: later, level: 6 }], doses: [] },
    })]);
  });

  it('the management list never carries pain data', async () => {
    const { app, addLinkedPatient } = setupApp();
    const p = await addLinkedPatient('Patient 1');
    await request(app).post('/api/readings').set(asPatient(p.id)).send({ id: 'r', at: NOW, level: 6 }).expect(201);
    const [listed] = (await request(app).get('/api/admin/patients').set({ 'x-admin-key': 'test-admin-key-9876543210' })).body.patients;
    expect(listed).not.toHaveProperty('latestReading');
    expect(listed).not.toHaveProperty('recent');
  });
});

describe('logging a visit', () => {
  const visit = (id: string, extra: Record<string, unknown> = {}) => ({ id, by: '108', ...extra });

  it('needs the staff key and an existing patient; a patient id cannot log visits', async () => {
    const { app, addPatient } = setupApp();
    const p = await addPatient('Patient 1');
    await request(app).post(`/api/staff/patients/${p.id}/visits`).send(visit('v1')).expect(401);
    await request(app).post(`/api/staff/patients/${p.id}/visits`).set(asPatient(p.id)).send(visit('v1')).expect(401);
    await request(app).post('/api/staff/patients/11111111-1111-4111-8111-111111111111/visits').set(staff).send(visit('v1')).expect(404);
    await request(app).post(`/api/staff/patients/${p.id}/visits`).set(staff).send({ id: 'v1' }).expect(400);
  });

  it('medication given: stored as a dose with amount, unit, route and note, at the server time, and its reminder is scheduled', async () => {
    const { app, repo, addPatient } = setupApp();
    const p = await addPatient('Patient 1');
    const res = await request(app).post(`/api/staff/patients/${p.id}/visits`).set(staff)
      .send(visit('v1', { medication: { drug: 'M', amount: '2,5', unit: 'mg', route: 'iv' }, note: 'resting', at: 1 })).expect(201);
    expect(res.body).toEqual({ id: 'v1', at: NOW });
    expect((await repo.getData(p.id)).doses).toEqual([{ id: 'v1', at: NOW, drug: 'M', by: '108', amount: 2.5, unit: 'mg', route: 'iv', note: 'resting' }]);
    expect(await repo.getReminder(p.id, 'dose-v1')).toMatchObject({ kind: 'dose', drug: 'M' });
  });

  it('other medication keeps its name', async () => {
    const { app, repo, addPatient } = setupApp();
    const p = await addPatient('Patient 1');
    await request(app).post(`/api/staff/patients/${p.id}/visits`).set(staff)
      .send(visit('v1', { medication: { drug: 'O', name: 'Oxycodone', amount: 5, unit: 'mg', route: 'oral' } })).expect(201);
    expect((await repo.getData(p.id)).doses[0]).toMatchObject({ drug: 'O', name: 'Oxycodone' });
  });

  it('pain at the visit is a reading marked with the staff number, and cancels pending reminders', async () => {
    const { app, repo, reminders, addPatient } = setupApp();
    const p = await addPatient('Patient 1');
    await reminders.scheduleForDose(p.id, 'P', NOW, 'dose-old');
    await request(app).post(`/api/staff/patients/${p.id}/visits`).set(staff).send(visit('v1', { pain: 4 })).expect(201);
    const data = await repo.getData(p.id);
    expect(data.readings).toEqual([{ id: 'v1-pain', at: NOW, level: 4, by: '108' }]);
    expect(await repo.getReminder(p.id, 'dose-old')).toBeNull();
    // No medication: the visit itself is kept.
    expect(data.visits).toEqual([{ id: 'v1', at: NOW, by: '108' }]);
  });

  it('no medication and no pain: just the visit, with its note', async () => {
    const { app, repo, addPatient } = setupApp();
    const p = await addPatient('Patient 1');
    await request(app).post(`/api/staff/patients/${p.id}/visits`).set(staff).send(visit('v1', { note: 'Repositioned patient' })).expect(201);
    expect(await repo.getData(p.id)).toEqual({ readings: [], doses: [], visits: [{ id: 'v1', at: NOW, by: '108', note: 'Repositioned patient' }] });
  });

  it('saving the same visit again changes nothing (safe retries)', async () => {
    const { app, repo, addPatient } = setupApp();
    const p = await addPatient('Patient 1');
    const body = visit('v1', { medication: { drug: 'P', amount: 1, unit: 'g', route: 'oral' }, pain: 5 });
    await request(app).post(`/api/staff/patients/${p.id}/visits`).set(staff).send(body).expect(201);
    await request(app).post(`/api/staff/patients/${p.id}/visits`).set(staff).send(body).expect(201);
    const data = await repo.getData(p.id);
    expect(data.doses).toHaveLength(1);
    expect(data.readings).toHaveLength(1);
  });

  it('the patient’s own reading endpoint cannot pass itself off as staff', async () => {
    const { app, repo, addLinkedPatient } = setupApp();
    const p = await addLinkedPatient('Patient 1');
    await request(app).post('/api/readings').set(asPatient(p.id)).send({ id: 'r1', at: NOW, level: 3, by: '108' }).expect(201);
    expect((await repo.getData(p.id)).readings[0]).not.toHaveProperty('by');
  });

  it('visits show in the staff history', async () => {
    const { app, addPatient } = setupApp();
    const p = await addPatient('Patient 1');
    await request(app).post(`/api/staff/patients/${p.id}/visits`).set(staff).send(visit('v1', { note: 'ok' })).expect(201);
    expect((await request(app).get(`/api/staff/patients/${p.id}/history`).set(staff)).body.data.visits).toEqual([{ id: 'v1', at: NOW, by: '108', note: 'ok' }]);
  });
});
