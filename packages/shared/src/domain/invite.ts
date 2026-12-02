/** Characters used in invite codes. No 0/O, 1/I/L or U, so a code typed from a screen or read aloud is unambiguous. */
export const INVITE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
export const INVITE_CODE_LENGTH = 10;
/** How long an invite code works after staff create it. */
export const INVITE_TTL_MS = 24 * 60 * 60_000;

const CODE = new RegExp(`^[${INVITE_ALPHABET}]{${INVITE_CODE_LENGTH}}$`);

/** Accepts a code as typed or scanned: case and spaces/dashes don't matter. Returns the bare code, or null if malformed. */
export function normalizeInviteCode(x: unknown): string | null {
  if (typeof x !== 'string' || x.length > 64) return null;
  const s = x.toUpperCase().replace(/[\s-]/g, '');
  return CODE.test(s) ? s : null;
}

/** For display: "ABCDE-FGHJK". */
export function formatInviteCode(code: string): string {
  return `${code.slice(0, 5)}-${code.slice(5)}`;
}

/** Patient-app path that links a phone with this code. The code is in the fragment, so it never reaches a server or its logs. */
export function joinPath(code: string): string {
  return `/join#${code}`;
}

/** Reads the code from a join link's fragment (`#ABCDE-FGHJK` or `#ABCDEFGHJK`). */
export function codeFromHash(hash: string): string | null {
  return normalizeInviteCode(hash.replace(/^#/, ''));
}
