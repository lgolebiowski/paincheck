import { createHash, timingSafeEqual } from 'node:crypto';
import { normalizeInviteCode } from '@paincheck/shared/domain/invite';
import { parsePatientLabel } from '@paincheck/shared/domain/patient';
import type { PatientsService } from './patients';
import type { RecordsService } from './records';
import type { ReminderService } from './reminders';
import type { DrugCode, Dose, Lang, PatientData, Reading, StoredSubscription } from './types';

export interface ApiRequest {
  method: string;
  path: string;
  body: unknown;
  /** Value of the `x-patient-id` header, if any. It is the patient's secret: whoever holds it can use their data. */
  patientId: string | null;
  /** Value of the `x-staff-key` header, if any. Staff routes (`/api/staff/*`) require it. */
  staffKey: string | null;
}

export interface RouterDeps {
  reminders: ReminderService;
  records: RecordsService;
  patients: PatientsService;
  /** The shared staff key, or null when staff access is not set up (staff routes then answer 503). */
  getStaffKey: () => Promise<string | null>;
}
export interface ApiResponse { status: number; body?: unknown }
export type Router = (req: ApiRequest) => Promise<ApiResponse>;

/** Largest request body accepted (a 500+500 item import fits comfortably). */
export const MAX_BODY_BYTES = 100_000;
/** Largest bulk import accepted by PUT /api/data. */
export const MAX_IMPORT_ITEMS = 500;
/** Readings/doses stamped further than this in the future are rejected (clock skew allowance). */
const MAX_FUTURE_MS = 5 * 60_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RECORD_ID = /^[A-Za-z0-9_-]{1,64}$/;
const STAFF_ID = /^[A-Za-z0-9]{1,16}$/;

const isLang = (x: unknown): x is Lang => x === 'en' || x === 'pl';
const isDrug = (x: unknown): x is DrugCode => x === 'P' || x === 'M';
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

function parseDose(x: unknown, now: number): Dose | null {
  if (!isObj(x) || typeof x.id !== 'string' || !RECORD_ID.test(x.id)) return null;
  const { drug, at, by } = x;
  if (!isDrug(drug) || typeof by !== 'string' || !STAFF_ID.test(by)) return null;
  if (typeof at !== 'number' || !Number.isFinite(at) || at < 0 || at > now + MAX_FUTURE_MS) return null;
  return { id: x.id, at, drug, by };
}

function parseData(body: unknown, now: number): PatientData | null {
  if (!isObj(body) || !Array.isArray(body.readings) || !Array.isArray(body.doses)) return null;
  if (body.readings.length > MAX_IMPORT_ITEMS || body.doses.length > MAX_IMPORT_ITEMS) return null;
  const readings = body.readings.map((r) => parseReading(r, now));
  const doses = body.doses.map((d) => parseDose(d, now));
  if (readings.includes(null) || doses.includes(null)) return null;
  return { readings: readings as Reading[], doses: doses as Dose[] };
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
  const { reminders, records, patients, getStaffKey } = deps;

  /** Staff routes: the shared staff key is checked before the route is even looked up. */
  async function staffRoute(route: string, body: unknown, staffKey: string | null): Promise<ApiResponse> {
    const expected = await getStaffKey();
    if (!expected) return { status: 503, body: { error: 'staff access is not configured' } };
    if (!staffKey || !sameSecret(staffKey, expected)) return { status: 401, body: { error: 'missing or invalid staff key' } };
    const b = isObj(body) ? body : {};

    switch (route) {
      case 'GET /api/staff/patients':
        return { status: 200, body: { patients: await patients.list() } };
      case 'POST /api/staff/patients': {
        const label = parsePatientLabel(b.label);
        if (!label) return bad('invalid label');
        return { status: 201, body: await patients.add(label) };
      }
      default: {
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

  return async ({ method, path, body, patientId, staffKey }) => {
    const route = `${method.toUpperCase()} ${path.replace(/\/+$/, '')}`;

    if (route === 'GET /api/push/key') return { status: 200, body: { publicKey: await getPublicKey() } };
    if (!route.includes('/api/')) return { status: 404, body: { error: 'not found' } };
    if (path.startsWith('/api/staff/')) return staffRoute(route, body, staffKey);

    // A phone swaps a single-use invite code for its patient id. Unknown, used and expired codes all get the same answer.
    if (route === 'POST /api/join') {
      const code = normalizeInviteCode(isObj(body) ? body.code : undefined);
      const id = code ? await patients.join(code) : null;
      return id ? { status: 200, body: { patientId: id } } : { status: 404, body: { error: 'invalid or expired code' } };
    }

    // Every other endpoint acts on one patient's data: only patients staff added (and whose phone joined) may use it.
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
      case 'GET /api/data':
        return { status: 200, body: await records.getData(patientId) };
      case 'PUT /api/data': {
        const data = parseData(body, now());
        if (!data) return bad('invalid data');
        await records.replaceData(patientId, data);
        return { status: 204 };
      }
      case 'POST /api/readings': {
        const reading = parseReading(body, now());
        if (!reading) return bad('invalid reading');
        return { status: 201, body: await records.recordReading(patientId, reading) };
      }
      case 'POST /api/doses': {
        const dose = parseDose(body, now());
        if (!dose) return bad('invalid dose');
        return { status: 201, body: await records.recordDose(patientId, dose) };
      }
      case 'POST /api/reminders/snooze':
        return { status: 200, body: { dueAt: (await reminders.snooze(patientId)).dueAt } };
      default:
        return { status: 404, body: { error: 'not found' } };
    }
  };
}
