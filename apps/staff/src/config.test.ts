import { describe, expect, it } from 'vitest';
import { loadRuntimeConfig, patientAppUrl } from './config';

const json = (body: unknown, status = 200) => async () => new Response(JSON.stringify(body), { status });

describe('patientAppUrl', () => {
  it('prefers the deployment’s config.json', () => {
    expect(patientAppUrl({ VITE_PATIENT_APP_URL: 'https://build.example' } as ImportMetaEnv, { protocol: 'https:', hostname: 'staff.example' }, { patientAppUrl: 'https://d123.cloudfront.net' }))
      .toBe('https://d123.cloudfront.net');
  });

  it('then the build-time setting', () => {
    expect(patientAppUrl({ VITE_PATIENT_APP_URL: 'https://patient.example.org/' } as ImportMetaEnv, { protocol: 'https:', hostname: 'staff.example.org' })).toBe('https://patient.example.org');
  });

  it('defaults to the patient dev server on the same host', () => {
    expect(patientAppUrl({} as ImportMetaEnv, { protocol: 'http:', hostname: '192.168.1.20' })).toBe('http://192.168.1.20:5173');
  });
});

describe('loadRuntimeConfig', () => {
  it('reads the patient app address', async () => {
    expect(await loadRuntimeConfig(json({ patientAppUrl: 'https://d123.cloudfront.net' }))).toEqual({ patientAppUrl: 'https://d123.cloudfront.net' });
  });

  it('treats a missing, broken or odd config as none', async () => {
    expect(await loadRuntimeConfig(json({}, 404))).toEqual({});
    expect(await loadRuntimeConfig(async () => new Response('<html>', { status: 200 }))).toEqual({});
    expect(await loadRuntimeConfig(json({ patientAppUrl: 'javascript:alert(1)' }))).toEqual({});
    expect(await loadRuntimeConfig(async () => { throw new TypeError('Failed to fetch'); })).toEqual({});
  });
});
