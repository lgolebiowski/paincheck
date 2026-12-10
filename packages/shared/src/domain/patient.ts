export const MAX_DISPLAY_ID_LENGTH = 40;
export const MAX_DESCRIPTION_LENGTH = 200;
export const MAX_BED_LENGTH = 20;

/** Collapses whitespace runs to one space and trims. Null if empty, too long, or containing control or invisible formatting characters (which could make one value look like another). */
function tidy(x: unknown, max: number): string | null {
  if (typeof x !== 'string') return null;
  const s = x.replace(/\s+/g, ' ').trim();
  if (s.length === 0 || s.length > max) return null;
  return /[\p{Cc}\p{Cf}]/u.test(s) ? null : s;
}

/** A patient's displayId as entered: tidied, 1–MAX_DISPLAY_ID_LENGTH characters. Null if invalid. */
export function parseDisplayId(x: unknown): string | null {
  return tidy(x, MAX_DISPLAY_ID_LENGTH);
}

/**
 * The optional description: absent, empty or blank means none (`undefined`); otherwise tidied and at most
 * MAX_DESCRIPTION_LENGTH characters. Null if invalid.
 */
export function parseDescription(x: unknown): string | undefined | null {
  if (x === undefined || x === null || (typeof x === 'string' && x.trim() === '')) return undefined;
  return tidy(x, MAX_DESCRIPTION_LENGTH);
}

/** The optional bed (e.g. "12", "4B"): absent or blank means none (`undefined`); otherwise tidied, at most MAX_BED_LENGTH characters. Null if invalid. */
export function parseBed(x: unknown): string | undefined | null {
  if (x === undefined || x === null || (typeof x === 'string' && x.trim() === '')) return undefined;
  return tidy(x, MAX_BED_LENGTH);
}

/** What makes two displayIds "the same" for uniqueness: case and spacing don't count ("bed 12" = "Bed  12"). */
export function displayIdKey(displayId: string): string {
  return displayId.replace(/\s+/g, ' ').trim().toLocaleUpperCase('en');
}
