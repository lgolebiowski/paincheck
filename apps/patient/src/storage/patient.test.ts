import { beforeEach, describe, expect, it } from 'vitest';
import { getPatientId } from './patient';

describe('getPatientId', () => {
  beforeEach(() => window.localStorage.clear());

  it('creates a UUID once and keeps returning it', () => {
    const a = getPatientId();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(getPatientId()).toBe(a);
  });

  it('replaces a corrupted stored value', () => {
    window.localStorage.setItem('painApp.patientId', 'oops');
    const id = getPatientId();
    expect(id).not.toBe('oops');
    expect(getPatientId()).toBe(id);
  });

  it('different browsers (storages) get different ids', () => {
    const other: Storage = { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {}, key: () => null, length: 0 };
    expect(getPatientId(other)).not.toBe(getPatientId(window.localStorage));
  });
});
