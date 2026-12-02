export const MAX_LABEL_LENGTH = 40;

/**
 * Checks and tidies a staff-entered patient label: runs of whitespace become one space and the ends are trimmed.
 * Returns null if the result is empty, longer than MAX_LABEL_LENGTH, or contains control or invisible formatting
 * characters (which could make one label look like another).
 */
export function parsePatientLabel(x: unknown): string | null {
  if (typeof x !== 'string') return null;
  const s = x.replace(/\s+/g, ' ').trim();
  if (s.length === 0 || s.length > MAX_LABEL_LENGTH) return null;
  return /[\p{Cc}\p{Cf}]/u.test(s) ? null : s;
}
