import { createHash, timingSafeEqual } from 'node:crypto';
import { normalizeInviteCode } from '@paincheck/shared/domain/invite';
import { parseVisit } from '@paincheck/shared/domain/visit';
import { parseBed, parseDescription, parseDisplayId } from '@paincheck/shared/domain/patient';
import type { PatientsService } from './patients';
import type { RecordsService } from './records';
import type { ReminderService } from './reminders';
import type { Lang, Reading, StoredSubscription } from './types';

export interface ApiRequest {
  method: string;
  path: string;
  body: unknown;
  /** Value of the `x-patient-id` header, if any. It is the patient's secret: whoever holds it can use their data. */
  patientId: string | null;
  /** Value of the `x-staff-key` header, if any. Staff routes (`/api/staff/*`) require it. */
  staffKey: string | null;
  /** Value of the `x-admin-key` header, if any. Management routes (`/api/admin/*`) require it. */
  adminKey: string | null;
}

export interface RouterDeps {
  reminders: ReminderService;
  records: RecordsService;
  patients: PatientsService;
  /** The shared staff key, or null when staff access is not set up (staff routes then answer 503). */
  getStaffKey: () => Promise<string | null>;
  /** The shared admin key for the management app, or null when not set up (admin routes then answer 503). */
  getAdminKey: () => Promise<string | null>;
}
export interface ApiResponse { status: number; body?: unknown }
export type Router = (req: ApiRequest) => Promise<ApiResponse>;

/** Largest request body accepted. */
export const MAX_BODY_BYTES = 100_000;
/** Readings stamped further than this in the future are rejected (clock skew allowance). */
const MAX_FUTURE_MS = 5 * 60_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RECORD_ID = /^[A-Za-z0-9_-]{1,64}$/;

const isLang = (x: unknown): x is Lang => x === 'en' || x === 'pl';
const isStr = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length < 2048;
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const bad = (error: string): ApiResponse => ({ status: 400, body: { error } });

export function isPatientId(x: unknown): x is string {
  return typeof x === 'string' && UUID.test(x);
}

function parseSubscription(body: unknown): StoredSubscription | null {
  if (!isObj(body)) return null;
  const s = body.subscription;
  if (!isObj(s) || !isStr(s.endpoint) || !isObj(s.keys) || !isStr(s.keys.p256dh) || !isStr(s.keys.auth)) return null;
  if (!s.endpoint.startsWith('https://')) return null;
  return { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth }, lang: isLang(body.lang) ? body.lang : 'en' };
}

function parseReading(x: unknown, now: number): Reading | null {
  if (!isObj(x) || typeof x.id !== 'string' || !RECORD_ID.test(x.id)) return null;
  const { level, at } = x;
  if (typeof level !== 'number' || !Number.isInteger(level) || level < 0 || level > 10) return null;
  if (typeof at !== 'number' || !Number.isFinite(at) || at < 0 || at > now + MAX_FUTURE_MS) return null;
  return { id: x.id, at, level };
}

/** Constant-time comparison; hashing first makes the inputs equal length. */
function sameSecret(given: string, expected: string): boolean {
  const digest = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(digest(given), digest(expected));
}

/** Framework-free API, shared by the local Express server and the Lambda handler. */
export function createRouter(
  deps: RouterDeps,
  getPublicKey: () => Promise<string>,
  now: () => number = Date.now,
): Router {
  const { reminders, records, patients, getStaffKey, getAdminKey } = deps;

  /** Checks a shared key before the route is even looked up. Returns the refusal, or null to go ahead. */
  async function refuse(who: 'staff' | 'admin', given: string | null, getExpected: () => Promise<string | null>): Promise<ApiResponse | null> {
    const expected = await getExpected();
    if (!expected) return { status: 503, body: { error: `${who} access is not configured` } };
    if (!given || !sameSecret(given, expected)) return { status: 401, body: { error: `missing or invalid ${who} key` } };
    return null;
  }

  /** Management routes: list, add and delete patients. */
  async function adminRoute(route: string, body: unknown, adminKey: string | null): Promise<ApiResponse> {
    const refused = await refuse('admin', adminKey, getAdminKey);
    if (refused) return refused;
    const b = isObj(body) ? body : {};

    switch (route) {
      case 'GET /api/admin/patients':
        return { status: 200, body: { patients: await patients.list() } };
      case 'POST /api/admin/patients': {
        const displayId = parseDisplayId(b.displayId);
        if (!displayId) return bad('invalid displayId');
        const description = parseDescription(b.description);
        if (description === null) return bad('invalid description');
        const bed = parseBed(b.bed);
        if (bed === null) return bad('invalid bed');
        const added = await patients.add({ displayId, description, bed });
        return added === 'duplicate' ? { status: 409, body: { error: 'displayId already in use' } } : { status: 201, body: added };
      }
      default: {
        const del = /^DELETE \/api\/admin\/patients\/([^/]+)$/.exec(route);
        if (del) {
          const id = del[1]!;
          return isPatientId(id) && (await patients.remove(id)) ? { status: 204 } : { status: 404, body: { error: 'no such patient' } };
        }
        return { status: 404, body: { error: 'not found' } };
      }
    }
  }

  /** Staff routes: the patient list, linking a phone, a patient's history, and logging visits. Adding and deleting patients is for the management app. */
  async function staffRoute(route: string, body: unknown, staffKey: string | null): Promise<ApiResponse> {
    const refused = await refuse('staff', staffKey, getStaffKey);
    if (refused) return refused;

    switch (route) {
      case 'GET /api/staff/patients':
        return { status: 200, body: { patients: await patients.overview() } };
      default: {
        const history = /^GET \/api\/staff\/patients\/([^/]+)\/history$/.exec(route);
        if (history) {
          const id = history[1]!;
          const found = isPatientId(id) ? await patients.history(id) : null;
          return found ? { status: 200, body: found } : { status: 404, body: { error: 'no such patient' } };
        }
        const visit = /^POST \/api\/staff\/patients\/([^/]+)\/visits$/.exec(route);
        if (visit) {
          const id = visit[1]!;
          if (!isPatientId(id) || !(await patients.exists(id))) return { status: 404, body: { error: 'no such patient' } };
          const input = parseVisit(body);
          return input ? { status: 201, body: await records.recordVisit(id, input) } : bad('invalid visit');
        }
        const invite = /^POST \/api\/staff\/patients\/([^/]+)\/invite$/.exec(route);
        if (invite) {
          const id = invite[1]!;
          const created = isPatientId(id) ? await patients.invite(id) : null;
          return created ? { status: 201, body: created } : { status: 404, body: { error: 'no such patient' } };
        }
        return { status: 404, body: { error: 'not found' } };
      }
    }
  }

  return async ({ method, path, body, patientId, staffKey, adminKey }) => {
    const route = `${method.toUpperCase()} ${path.replace(/\/+$/, '')}`;

    if (route === 'GET /api/push/key') return { status: 200, body: { publicKey: await getPublicKey() } };
    if (!route.includes('/api/')) return { status: 404, body: { error: 'not found' } };
    if (path.startsWith('/api/admin/')) return adminRoute(route, body, adminKey);
    if (path.startsWith('/api/staff/')) return staffRoute(route, body, staffKey);

    // A phone swaps a single-use invite code for its patient id. Unknown, used and expired codes all get the same answer.
    if (route === 'POST /api/join') {
      const code = normalizeInviteCode(isObj(body) ? body.code : undefined);
      const id = code ? await patients.join(code) : null;
      return id ? { status: 200, body: { patientId: id } } : { status: 404, body: { error: 'invalid or expired code' } };
    }

    // Patient endpoints: send readings, manage push, snooze. A patient can't read their history or record doses; those are for staff.
    // Only patients staff added (and whose phone joined) may use them.
    if (!isPatientId(patientId) || !(await patients.exists(patientId))) return { status: 401, body: { error: 'missing or unknown patient id' } };
    const b = isObj(body) ? body : {};

    switch (route) {
      case 'POST /api/push/subscribe': {
        const sub = parseSubscription(body);
        if (!sub) return bad('invalid subscription');
        await reminders.addSubscription(patientId, sub);
        return { status: 204 };
      }
      case 'POST /api/push/unsubscribe':
        if (!isStr(b.endpoint)) return bad('invalid endpoint');
        await reminders.removeSubscription(patientId, b.endpoint);
        return { status: 204 };
      case 'POST /api/push/test':
        return { status: 200, body: { sent: await reminders.notify(patientId) } };
      case 'POST /api/readings': {
        const reading = parseReading(body, now());
        if (!reading) return bad('invalid reading');
        return { status: 201, body: await records.recordReading(patientId, reading) };
      }
      case 'POST /api/reminders/snooze':
        return { status: 200, body: { dueAt: (await reminders.snooze(patientId)).dueAt } };
      default:
        return { status: 404, body: { error: 'not found' } };
    }
  };
}
