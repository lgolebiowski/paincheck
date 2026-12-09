import { describe, expect, it } from 'vitest';
import { displayIdKey, MAX_BED_LENGTH, MAX_DESCRIPTION_LENGTH, MAX_DISPLAY_ID_LENGTH, parseBed, parseDescription, parseDisplayId } from './patient';

describe('parseDisplayId', () => {
  it('accepts an id and tidies whitespace', () => {
    expect(parseDisplayId('Bed 12')).toBe('Bed 12');
    expect(parseDisplayId('  4B   bed\t12 \n')).toBe('4B bed 12');
    expect(parseDisplayId('Łóżko 3')).toBe('Łóżko 3');
  });

  it('rejects empty, too long and non-string values', () => {
    for (const bad of ['', '   ', 'x'.repeat(MAX_DISPLAY_ID_LENGTH + 1), 12, null, undefined]) expect(parseDisplayId(bad)).toBeNull();
    expect(parseDisplayId('x'.repeat(MAX_DISPLAY_ID_LENGTH))).toHaveLength(MAX_DISPLAY_ID_LENGTH);
  });

  it('rejects control and invisible formatting characters', () => {
    expect(parseDisplayId('Bed\u000012')).toBeNull();
    expect(parseDisplayId('Bed 12‮')).toBeNull(); // right-to-left override
    expect(parseDisplayId('Bed​12')).toBeNull(); // zero-width space
  });
});

describe('parseDescription', () => {
  it('is optional: missing or blank means none', () => {
    for (const none of [undefined, null, '', '   ']) expect(parseDescription(none)).toBeUndefined();
  });

  it('tidies a description and enforces the limits', () => {
    expect(parseDescription('  hip   replacement ')).toBe('hip replacement');
    expect(parseDescription('x'.repeat(MAX_DESCRIPTION_LENGTH))).toHaveLength(MAX_DESCRIPTION_LENGTH);
    expect(parseDescription('x'.repeat(MAX_DESCRIPTION_LENGTH + 1))).toBeNull();
    expect(parseDescription(42)).toBeNull();
    expect(parseDescription('note‮')).toBeNull();
  });
});

describe('displayIdKey', () => {
  it('ignores case and spacing', () => {
    expect(displayIdKey('bed  12')).toBe(displayIdKey('Bed 12'));
    expect(displayIdKey('Bed 12')).not.toBe(displayIdKey('Bed 13'));
  });
});

describe('parseBed', () => {
  it('is optional and tidied', () => {
    for (const none of [undefined, null, '', '  ']) expect(parseBed(none)).toBeUndefined();
    expect(parseBed(' 4B ')).toBe('4B');
    expect(parseBed('x'.repeat(MAX_BED_LENGTH))).toHaveLength(MAX_BED_LENGTH);
    expect(parseBed('x'.repeat(MAX_BED_LENGTH + 1))).toBeNull();
    expect(parseBed(12)).toBeNull();
  });
});
