import { describe, expect, it } from 'vitest';
import { patientAppUrl } from './config';

describe('patientAppUrl', () => {
  it('uses the configured patient app address', () => {
    expect(patientAppUrl({ VITE_PATIENT_APP_URL: 'https://patient.example.org/' } as ImportMetaEnv, { protocol: 'https:', hostname: 'staff.example.org' })).toBe('https://patient.example.org');
  });

  it('defaults to the patient dev server on the same host', () => {
    expect(patientAppUrl({} as ImportMetaEnv, { protocol: 'http:', hostname: '192.168.1.20' })).toBe('http://192.168.1.20:5173');
  });
});
