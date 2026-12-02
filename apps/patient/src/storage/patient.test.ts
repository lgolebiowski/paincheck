import { beforeEach, describe, expect, it } from 'vitest';
import { forgetPatientId, readPatientId, savePatientId } from './patient';

const ID = '11111111-1111-4111-8111-111111111111';

describe('patient id on this phone', () => {
  beforeEach(() => window.localStorage.clear());

  it('is absent until the phone joins: the app never makes one up', () => {
    expect(readPatientId()).toBeNull();
    expect(readPatientId()).toBeNull();
    expect(window.localStorage.length).toBe(0);
  });

  it('keeps the id from joining, and forgets it on request', () => {
    savePatientId(ID);
    expect(readPatientId()).toBe(ID);
    forgetPatientId();
    expect(readPatientId()).toBeNull();
  });

  it('ignores a corrupted stored value and refuses to save one', () => {
    window.localStorage.setItem('painApp.patientId', 'oops');
    expect(readPatientId()).toBeNull();
    expect(() => savePatientId('oops')).toThrow();
  });
});
