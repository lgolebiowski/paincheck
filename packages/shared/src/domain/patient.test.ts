import { describe, expect, it } from 'vitest';
import { MAX_LABEL_LENGTH, parsePatientLabel } from './patient';

describe('parsePatientLabel', () => {
  it('accepts a bed or room label and tidies whitespace', () => {
    expect(parsePatientLabel('Bed 12')).toBe('Bed 12');
    expect(parsePatientLabel('  4B   bed\t12 \n')).toBe('4B bed 12');
    expect(parsePatientLabel('Łóżko 3')).toBe('Łóżko 3');
  });

  it('rejects empty, too long and non-string values', () => {
    expect(parsePatientLabel('')).toBeNull();
    expect(parsePatientLabel('   ')).toBeNull();
    expect(parsePatientLabel('x'.repeat(MAX_LABEL_LENGTH))).toHaveLength(MAX_LABEL_LENGTH);
    expect(parsePatientLabel('x'.repeat(MAX_LABEL_LENGTH + 1))).toBeNull();
    expect(parsePatientLabel(12)).toBeNull();
    expect(parsePatientLabel(null)).toBeNull();
  });

  it('rejects control and invisible formatting characters', () => {
    expect(parsePatientLabel('Bed\u000012')).toBeNull();
    expect(parsePatientLabel('Bed 12‮')).toBeNull(); // right-to-left override
    expect(parsePatientLabel('Bed​12')).toBeNull(); // zero-width space
  });
});
