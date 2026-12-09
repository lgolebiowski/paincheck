import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import * as webpush from 'web-push';
import { createApp } from './app';
import { createDbStore } from './db';
import { PatientsService } from './patients';
import { RecordsService } from './records';
import { createFileRepo } from './repo';
import { DEFAULT_REMINDER_DELAY_MS, ReminderService } from './reminders';
import { createSender } from './sender';

const here = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR ?? resolve(here, '../data');
const PORT = Number(process.env.PORT ?? 8787);

function loadVapid(): { publicKey: string; privateKey: string } {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  }
  const file = join(DATA_DIR, 'vapid.json');
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')) as { publicKey: string; privateKey: string };
  const keys = webpush.generateVAPIDKeys();
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(file, JSON.stringify(keys), { mode: 0o600 });
  console.log(`Generated VAPID keys in ${file}`);
  return keys;
}

/** A shared key from the environment variable, else one generated once into the data dir. */
function loadKey(envName: 'STAFF_KEY' | 'ADMIN_KEY', fileName: string): { key: string; source: string } {
  const fromEnv = process.env[envName];
  if (fromEnv) return { key: fromEnv, source: envName };
  const file = join(DATA_DIR, fileName);
  if (existsSync(file)) return { key: readFileSync(file, 'utf8').trim(), source: file };
  const key = randomBytes(18).toString('base64url');
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(file, key, { mode: 0o600 });
  return { key, source: `${file} (new)` };
}

const vapid = loadVapid();
const staff = loadKey('STAFF_KEY', 'staff-key.txt');
const admin = loadKey('ADMIN_KEY', 'admin-key.txt');
const send = createSender(webpush, { subject: process.env.VAPID_SUBJECT ?? 'https://localhost', ...vapid });

const repo = createFileRepo(createDbStore(join(DATA_DIR, 'db.json')));
const reminders: ReminderService = new ReminderService({
  repo,
  send,
  delayMs: Number(process.env.REMINDER_DELAY_MS ?? DEFAULT_REMINDER_DELAY_MS),
  // In-process: wait for the due time, then send.
  dispatch: async (patientId, r) => void reminders.fire(patientId, r.id).catch((e) => console.error('fire failed', e)),
});
// Re-arm reminders that were pending when this process last stopped.
for (const { patientId, reminder } of repo.listAllReminders()) void reminders.fire(patientId, reminder.id).catch((e) => console.error('fire failed', e));

const app = createApp({
  reminders,
  records: new RecordsService(repo, reminders),
  patients: new PatientsService(repo),
  getStaffKey: async () => staff.key,
  getAdminKey: async () => admin.key,
}, vapid.publicKey);
// Local development only: so the developer can sign in to the staff and management apps.
console.log(`Staff key: ${staff.key}  (from ${staff.source})`);
console.log(`Admin key: ${admin.key}  (from ${admin.source})`);

// The patient app's production build (`npm start` builds it first).
const dist = resolve(here, '../../patient/dist');
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get('/{*splat}', (_req, res) => void res.sendFile(join(dist, 'index.html')));
}

app.listen(PORT, () => console.log(`Pain check server on http://localhost:${PORT}`));
