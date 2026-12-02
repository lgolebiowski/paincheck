# Pain check — POC

Vite + React + TypeScript port of the `paincheck_figma` prototype.

## Repository layout
An npm workspaces monorepo; [Turborepo](https://turborepo.com) runs tasks across the packages and caches their results.

| Package | Path | What it is |
|---|---|---|
| `@paincheck/patient` | `apps/patient` | The patient PWA (Vite + React): pain check, history, push reminders. |
| `@paincheck/staff` | `apps/staff` | The medical staff app (Vite + React, no service worker): sign in with the staff key, see the patient list, add a patient. |
| `@paincheck/server` | `apps/server` | The API: framework-free router with Express (local) and Lambda (AWS) adapters. |
| `@paincheck/shared` | `packages/shared` | Code both apps use: domain types and pure logic (`domain/*`: pain scale, history computation, sample data), the language state and core strings (`i18n/LangContext`, `i18n/core`), `components/LangToggle`, `ApiError` (`api/http`) and the base CSS (`styles/base.css`). Imported as TypeScript source; no build step. Each app extends `CoreStrings` with its own strings and wraps the shared `LangProvider` in its own `i18n/LangContext.tsx`. |
| `@paincheck/infra` | `infra` | AWS CDK stack. See `infra/README.md`. |

Run everything from the repo root:

    npm install
    npm run dev        # patient app on :5173 + staff app on :5174 (both proxy /api) + reminder server on :8787
    npm run dev:web    # or just one of them (patient app)
    npm run dev:staff
    npm run dev:api
    npm start          # production: builds the patient app, then serves app + API on :8787
    npm test | npm run typecheck | npm run lint | npm run build    # all packages, via turbo

To run a task in one package: `npx turbo run test --filter=@paincheck/server`. Turbo replays unchanged results from `.turbo/` (git-ignored); add `--force` to rerun. `turbo.json`'s `transit` task makes a change in `packages/shared` invalidate the cached results of the packages that import it.
Turbo filters environment variables: a new variable a dev server or build needs must be added to `turbo.json` (`passThroughEnv`, or `env` if it changes the output).

Routes: `/` pick → confirm → saved, and `/history`. (`/check` redirects to `/`.)

## Push reminders (PWA + web push)
Logging a dose (History → "Staff: record a dose") stores it and schedules a push to *that patient's* devices after `REMINDER_DELAY_MS` (default 30 minutes).
Recording a pain reading cancels that patient's pending reminders. The notification's "In 10 min" action (Android/desktop) snoozes via the server.

1. Open the app → **Turn on reminders** (prompt on the main screen; also at the bottom of History) (allow notifications). On History, use **Send test reminder** to check delivery immediately.
2. Log a dose; the push arrives after the delay. For a quick demo run with e.g. `REMINDER_DELAY_MS=20000 npm run dev:api`.

Requirements and caveats:
- Push needs **HTTPS** (localhost is exempt). To try it on a phone, serve over HTTPS (e.g. a tunnel or deployment).
- **iPhone (iOS 16.4+)**: the app must be added to the Home Screen first, then opened from there. Set `VAPID_SUBJECT` to a real `mailto:` or `https:` contact (not localhost) or Apple rejects the push.
- Server state (per-patient records, the staff list of patients, subscriptions, pending reminders, VAPID keys, the staff key) lives in `apps/server/data/` (git-ignored). Override with `DATA_DIR`, `PORT`, `REMINDER_DELAY_MS`, `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `STAFF_KEY`.
- No real patient authentication yet: the patient ID is the only credential, and the staff dose panel is still inside the patient app. Not safe to expose publicly as-is.

## Staff app
Open http://localhost:5173 for the patient app and http://localhost:5174 for the staff app. The staff app asks once per device for the **staff key**, one secret shared by all staff. Locally it is `STAFF_KEY`, or else generated into `apps/server/data/staff-key.txt`; the server prints it when it starts. The key is checked with the server before it is saved (localStorage `painStaff.key`), and a 401 later signs the device out.
Staff add a patient with a bed or room label (not a name; 1–40 characters, checked by `parsePatientLabel` in `packages/shared`), and the server picks the patient's id.

### Linking a patient's phone
Adding a patient creates a **single-use invite code** (10 characters without look-alikes such as 0/O or 1/I, shown as `ABCDE-FGHJK`), valid for 24 hours. The staff app shows it as a QR code, a link (`<patient app>/join#CODE`) and the typed code; **Link phone** on the list creates a new one (codes are never shown again, and older codes keep working until used or expired). The code is in the URL fragment, so it never reaches a server or its logs.
The patient scans the QR code (or opens the patient app and types the code, which is also the way on iPhone, where a Home Screen app does not share Safari's storage) and taps **Connect**. `POST /api/join` uses the code up and returns the patient id, which the phone keeps (`painApp.patientId`). Phones no longer create their own ids: patient endpoints answer 401 to any id staff did not add, and on 401 the app forgets the id and shows the join screen (unsent readings are kept, not dropped).
The staff app puts the patient app's address in links and QR codes: `VITE_PATIENT_APP_URL` at build time, else the same host on port 5173. To try it with a real phone on the same Wi-Fi, run the two web apps on your network address and open the staff app by that address (e.g. http://192.168.1.20:5174), so its QR codes point at an address the phone can reach:

    npm run dev:api
    npm run dev -w @paincheck/patient -- --host
    npm run dev -w @paincheck/staff -- --host

## POC decisions
- Each linked phone acts as one patient. The patient id (UUID, made by the server when staff add the patient, kept in localStorage as `painApp.patientId`) is sent as the `x-patient-id` header. The server keys all data (readings, doses, push subscriptions, reminders) by it, so patients never see or notify each other. The ID is a bearer secret: anyone holding it can use that patient's data. Clearing browser data unlinks the phone; staff then create a new code.
- Readings and doses live on the server (DynamoDB / local JSON file) and are cached in localStorage. Changes made offline wait in an outbox and are sent when the connection returns (each record has a client-made id, so retries never duplicate). A new patient starts empty; "Load sample data" on History fills it with the prototype's 16–19 Nov 2026 data.
- Doses are normally given by staff; the History screen has a prototype-only "Staff: record a dose" panel so the loop is demonstrable.
- History stats, spike, and per-drug effect are computed from stored data (`packages/shared/src/domain/history.ts`), using the prototype's rules (before ≤60 min, after ≤45 min, response window 60 min, acceptable ≤3).
- The in-app lock screen is a demo of the notification; the real one comes from web push. Patient details on History are hard-coded sample text.
- Language (EN/PL) is shared via `painApp.lang`.

## Server layout
`apps/server/src/router.ts` is the framework-free API. Staff routes (`/api/staff/*`: `GET` and `POST /api/staff/patients`, `POST /api/staff/patients/:id/invite`) require the `x-staff-key` header and answer 503 when no staff key is configured. `POST /api/join` (invite code → patient id) and `GET /api/push/key` are public. Every other endpoint requires the `x-patient-id` of a patient staff added (main routes: `GET/PUT /api/data`, `POST /api/readings`, `POST /api/doses`, `/api/push/*`, `POST /api/reminders/snooze`). `app.ts` (Express, local) and `lambda.ts` (AWS) are thin adapters over it. Storage is the per-patient `Repo` interface (`repo.ts` JSON file locally, `dynamo.ts` on AWS). `ReminderService.fire()` waits until a reminder is due, atomically claims it, then sends, so cancel and snooze work and duplicate invocations can't double-send. Deployment: see `infra/README.md`.
