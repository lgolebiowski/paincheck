import { describe, expect, it } from 'vitest';
import { MAX_NOTE_LENGTH, parseAmount, parseStaffNumber, parseVisit } from './visit';

describe('parseVisit', () => {
  it('a visit with medication, pain and a note', () => {
    expect(parseVisit({ id: 'v1', by: ' 108 ', medication: { drug: 'M', amount: '2,5', unit: 'mg', route: 'iv' }, pain: 6, note: ' resting  now ' }))
      .toEqual({ id: 'v1', by: '108', medication: { drug: 'M', amount: 2.5, unit: 'mg', route: 'iv' }, pain: 6, note: 'resting now' });
  });

  it('a visit without medication (nothing else required)', () => {
    expect(parseVisit({ id: 'v2', by: 'RN108', note: '' })).toEqual({ id: 'v2', by: 'RN108' });
  });

  it('other medication needs a name; listed ones ignore it', () => {
    expect(parseVisit({ id: 'v', by: '1', medication: { drug: 'O', amount: 5, unit: 'ml', route: 'oral' } })).toBeNull();
    expect(parseVisit({ id: 'v', by: '1', medication: { drug: 'O', name: 'Oxycodone', amount: 5, unit: 'mg', route: 'oral' } })?.medication)
      .toEqual({ drug: 'O', name: 'Oxycodone', amount: 5, unit: 'mg', route: 'oral' });
    expect(parseVisit({ id: 'v', by: '1', medication: { drug: 'P', name: 'x', amount: 1, unit: 'g', route: 'oral' } })?.medication).not.toHaveProperty('name');
  });

  it('rejects bad input', () => {
    const ok = { id: 'v', by: '1' };
    for (const bad of [
      null, {}, { ...ok, id: 'bad id!' }, { ...ok, by: '' }, { ...ok, by: 'RN 108' },
      { ...ok, medication: { drug: 'X', amount: 1, unit: 'g', route: 'oral' } },
      { ...ok, medication: { drug: 'P', amount: 0, unit: 'g', route: 'oral' } },
      { ...ok, medication: { drug: 'P', amount: 1, unit: 'kg', route: 'oral' } },
      { ...ok, medication: { drug: 'P', amount: 1, unit: 'g', route: 'nasal' } },
      { ...ok, pain: 11 }, { ...ok, pain: 2.5 }, { ...ok, note: 'x'.repeat(MAX_NOTE_LENGTH + 1) }, { ...ok, note: 'a‮b' },
    ]) expect(parseVisit(bad)).toBeNull();
  });
});

describe('parseAmount / parseStaffNumber', () => {
  it('reads amounts with a dot or comma, above 0', () => {
    expect(parseAmount('2.5')).toBe(2.5);
    expect(parseAmount('2,5')).toBe(2.5);
    expect(parseAmount(400)).toBe(400);
    for (const bad of ['', '0', '-1', 'abc', '1e3', '1.', Infinity]) expect(parseAmount(bad)).toBeNull();
  });

  it('staff numbers are letters and digits', () => {
    expect(parseStaffNumber(' 214 ')).toBe('214');
    expect(parseStaffNumber('RN-1')).toBeNull();
  });
});
