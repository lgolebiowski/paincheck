import { describe, expect, it } from 'vitest';
import { codeFromHash, formatInviteCode, joinPath, normalizeInviteCode } from './invite';

describe('invite codes', () => {
  it('accept typed codes regardless of case, spaces and dashes', () => {
    expect(normalizeInviteCode('ABCDE-FGHJK')).toBe('ABCDEFGHJK');
    expect(normalizeInviteCode(' abcde fghjk ')).toBe('ABCDEFGHJK');
  });

  it('reject malformed codes, including look-alike characters', () => {
    for (const bad of ['', 'ABCDEFGHJ', 'ABCDEFGHJKM', 'ABCDEFGHJ0', 'ABCDEFGHJO', 'ABCDEFGHJ1', 'ABCDEFGHJI', 'ABCDE_FGHJ', 42, null]) {
      expect(normalizeInviteCode(bad)).toBeNull();
    }
  });

  it('format for display and round-trip through a join link', () => {
    expect(formatInviteCode('ABCDEFGHJK')).toBe('ABCDE-FGHJK');
    expect(joinPath('ABCDEFGHJK')).toBe('/join#ABCDEFGHJK');
    expect(codeFromHash('#ABCDEFGHJK')).toBe('ABCDEFGHJK');
    expect(codeFromHash('#abcde-fghjk')).toBe('ABCDEFGHJK');
    expect(codeFromHash('')).toBeNull();
  });
});
