// @vitest-environment node
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createDbStore } from './db';

describe('local JSON store', () => {
  it('reads patients saved before displayId replaced the bed/room label', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'pc-db-')), 'db.json');
    const id = '11111111-1111-4111-8111-111111111111';
    writeFileSync(file, JSON.stringify({ patients: { [id]: { subscriptions: [], reminders: [], readings: [], doses: [], profile: { id, label: 'Bed 4', createdAt: 1 } } } }));
    const store = createDbStore(file);
    expect(store.get().patients[id]!.profile).toEqual({ id, displayId: 'Bed 4', createdAt: 1 });
    expect(store.get().invites).toEqual({});
    store.save();
    expect(JSON.parse(readFileSync(file, 'utf8')).patients[id].profile).toEqual({ id, displayId: 'Bed 4', createdAt: 1 });
  });
});
