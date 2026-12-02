import { beforeEach, describe, expect, it } from 'vitest';
import { createFakeServer } from '../test/fakeServer';
import { createStore } from './store';

const P1 = '11111111-1111-4111-8111-111111111111';
const P2 = '22222222-2222-4222-8222-222222222222';
const flush = () => new Promise((r) => setTimeout(r, 0));

function setup(patientId = P1, server = createFakeServer(), storage: Storage = window.localStorage) {
  let n = 0;
  const store = createStore({ api: server.apiFor(patientId), patientId, storage, now: () => 1000, newId: () => `id${patientId.slice(0, 1)}${n++}` });
  return { store, server };
}

describe('store (send-only)', () => {
  beforeEach(() => window.localStorage.clear());

  it('sends a reading to the server', async () => {
    const { store, server } = setup();
    store.addReading(7, 5000);
    await flush();
    expect(server.data(P1).readings).toMatchObject([{ level: 7, at: 5000 }]);
  });

  it('rejects invalid levels', () => {
    const { store } = setup();
    expect(() => store.addReading(11)).toThrow(RangeError);
    expect(() => store.addReading(2.5)).toThrow(RangeError);
  });

  it('keeps a reading made offline, survives a reload, and sends it once back online', async () => {
    const server = createFakeServer();
    server.state.offline = true;
    setup(P1, server).store.addReading(4, 2000);
    await flush();
    expect(server.data(P1).readings).toHaveLength(0);

    server.state.offline = false;
    const reloaded = setup(P1, server).store;
    await reloaded.flush();
    await reloaded.flush();
    expect(server.data(P1).readings).toMatchObject([{ level: 4, at: 2000 }]);
    expect(server.data(P1).readings).toHaveLength(1);
  });

  it('drops a reading the server rejects for good, so it does not block the next one', async () => {
    const { store, server } = setup();
    server.state.rejectNext = 1;
    store.addReading(3, 1000);
    store.addReading(5, 1001);
    await flush();
    await store.flush();
    expect(server.data(P1).readings).toMatchObject([{ level: 5 }]);
  });

  it('keeps unsent readings when the server does not know the patient (401) instead of dropping them', async () => {
    const { store, server } = setup();
    server.state.unknownPatient = true;
    store.addReading(6, 5000);
    await flush();
    expect(server.data(P1).readings).toHaveLength(0);
    server.state.unknownPatient = false;
    await store.flush();
    expect(server.data(P1).readings).toMatchObject([{ level: 6 }]);
  });

  it('keeps each patient’s unsent readings apart', async () => {
    const server = createFakeServer();
    const a = setup(P1, server);
    const b = setup(P2, server);
    a.store.addReading(1);
    b.store.addReading(9);
    await flush();
    expect(server.data(P1).readings.map((r) => r.level)).toEqual([1]);
    expect(server.data(P2).readings.map((r) => r.level)).toEqual([9]);
  });

  describe('data left by older versions of the app', () => {
    it('removes the history they cached on the phone', () => {
      window.localStorage.setItem(`painApp.cache.v1:${P1}`, JSON.stringify({ readings: [{ id: 'r', at: 1, level: 5 }], doses: [] }));
      window.localStorage.setItem(`painApp.cache.v1:${P2}`, '{}');
      window.localStorage.setItem('painApp.lang', 'pl');
      setup();
      expect(window.localStorage.getItem(`painApp.cache.v1:${P1}`)).toBeNull();
      expect(window.localStorage.getItem(`painApp.cache.v1:${P2}`)).toBeNull();
      expect(window.localStorage.getItem('painApp.lang')).toBe('pl');
    });

    it('still sends their unsent readings, but not their unsent doses', async () => {
      window.localStorage.setItem(`painApp.outbox.v1:${P1}`, JSON.stringify([
        { kind: 'dose', item: { id: 'd1', at: 1, drug: 'P', by: '214' } },
        { kind: 'reading', item: { id: 'r1', at: 2, level: 8 } },
        { kind: 'reading', item: 'corrupt' },
      ]));
      const { store, server } = setup();
      await store.flush();
      expect(server.data(P1)).toEqual({ readings: [{ id: 'r1', at: 2, level: 8 }], doses: [] });
      expect(JSON.parse(window.localStorage.getItem(`painApp.outbox.v1:${P1}`)!)).toEqual([]);
    });
  });
});
