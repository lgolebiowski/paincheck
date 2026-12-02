import { beforeEach, describe, expect, it, vi } from 'vitest';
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

describe('store', () => {
  beforeEach(() => window.localStorage.clear());

  it('starts empty for a new patient (no sample data)', () => {
    expect(setup().store.getSnapshot()).toEqual({ readings: [], doses: [] });
  });

  it('shows a new reading immediately and sends it to the server', async () => {
    const { store, server } = setup();
    const l = vi.fn();
    store.subscribe(l);
    store.addReading(7, 5000);
    expect(store.getSnapshot().readings).toMatchObject([{ level: 7, at: 5000 }]);
    expect(l).toHaveBeenCalled();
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
    const first = setup(P1, server);
    first.store.addReading(6);
    await flush();
    expect(server.data(P1).readings).toHaveLength(0);

    const reloaded = setup(P1, server); // same localStorage = page reload
    expect(reloaded.store.getSnapshot().readings).toHaveLength(1);
    server.state.offline = false;
    await reloaded.store.refresh();
    expect(server.data(P1).readings).toHaveLength(1);
    expect(reloaded.store.getSnapshot().readings).toHaveLength(1);
  });

  it('does not duplicate a record that is retried after the server already stored it', async () => {
    const server = createFakeServer();
    const { store } = setup(P1, server);
    store.addDose('P', '214', 1000);
    await flush();
    const dose = server.data(P1).doses[0]!;
    await server.apiFor(P1).postDose(dose); // simulated retry of the same dose
    await store.refresh();
    expect(server.data(P1).doses).toHaveLength(1);
    expect(store.getSnapshot().doses).toHaveLength(1);
  });

  it('drops a record the server rejects so it cannot block later ones', async () => {
    const server = createFakeServer();
    const { store } = setup(P1, server);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    server.state.rejectNext = 1;
    store.addReading(3);
    await flush();
    store.addReading(4);
    await flush();
    expect(server.data(P1).readings.map((r) => r.level)).toEqual([4]);
  });

  it('refresh loads what the server has (e.g. records from another session)', async () => {
    const server = createFakeServer();
    await server.apiFor(P1).postReading({ id: 'x', at: 1, level: 2 });
    const { store } = setup(P1, server);
    await store.refresh();
    expect(store.getSnapshot().readings).toEqual([{ id: 'x', at: 1, level: 2 }]);
  });

  it('keeps cached data when refresh fails offline', async () => {
    const server = createFakeServer();
    const { store } = setup(P1, server);
    store.addReading(5);
    await flush();
    server.state.offline = true;
    await store.refresh();
    expect(store.getSnapshot().readings).toHaveLength(1);
  });

  it('resetToSample replaces this patient’s records on the server', async () => {
    const { store, server } = setup();
    store.addReading(1);
    await flush();
    await store.resetToSample();
    expect(server.data(P1).readings).toHaveLength(26);
    expect(store.getSnapshot().readings).toHaveLength(26);
  });

  it('two devices never see each other’s records', async () => {
    const server = createFakeServer();
    const a = setup(P1, server);
    const b = setup(P2, server, { ...window.localStorage, getItem: () => null, setItem: () => {} } as unknown as Storage);
    a.store.addReading(9);
    b.store.addDose('M', '1');
    await flush();
    await a.store.refresh();
    await b.store.refresh();
    expect(a.store.getSnapshot().readings).toHaveLength(1);
    expect(a.store.getSnapshot().doses).toHaveLength(0);
    expect(b.store.getSnapshot().readings).toHaveLength(0);
    expect(b.store.getSnapshot().doses).toHaveLength(1);
  });

  it('keeps unsent readings when the server does not know the patient (401) instead of dropping them', async () => {
    const { store, server } = setup();
    server.state.unknownPatient = true;
    store.addReading(6, 5000);
    await flush();
    expect(store.getSnapshot().readings).toMatchObject([{ level: 6 }]);
    server.state.unknownPatient = false;
    await store.refresh();
    expect(server.data(P1).readings).toMatchObject([{ level: 6 }]);
  });
});
