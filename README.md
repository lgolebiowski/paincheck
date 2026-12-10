# Pain check — POC

Vite + React + TypeScript port of the `paincheck_figma` prototype.

## Repository layout
An npm workspaces monorepo; [Turborepo](https://turborepo.com) runs tasks across the packages and caches their results.

| Package | Path | What it is |
|---|---|---|
| `@paincheck/patient` | `apps/patient` | The patient PWA (Vite + React): join with a staff code, record pain, push reminders. Patients can't see their history or record doses. |
| `@paincheck/staff` | `apps/staff` | The medical staff app (Vite + React, no service worker): sign in with the staff key, see the patient list, link a patient's phone, open their pain history. |
| `@paincheck/admin` | `apps/admin` | The central management app (Vite + React): sign in with the admin key, list, add and delete patients. |
| `@paincheck/server` | `apps/server` | The API: framework-free router with Express (local) and Lambda (AWS) adapters. |
| `@paincheck/shared` | `packages/shared` | Code both apps use: domain types and pure logic (`domain/*`: pain scale, history computation, sample data), the language state and core strings (`i18n/LangContext`, `i18n/core`), `components/LangToggle`, `ApiError` (`api/http`) and the base CSS (`styles/base.css`). Imported as TypeScript source; no build step. Each app extends `CoreStrings` with its own strings and wraps the shared `LangProvider` in its own `i18n/LangContext.tsx`. |
| `@paincheck/infra` | `infra` | AWS CDK stack. See `infra/README.md`. |

Run everything from the repo root:

    npm install
    npm run dev        # patient app :5173, staff app :5174, management app :5175 (all proxy /api) + reminder server :8787
    npm run dev:web    # or just one of them (patient app)
    npm run dev:staff
    npm run dev:admin
    npm run dev:api
    npm start          # production: builds the patient app, then serves app + API on :8787
    npm test | npm run typecheck | npm run lint | npm run build    # all packages, via turbo

To run a task in one package: `npx turbo run test --filter=@paincheck/server`. Turbo replays unchanged results from `.turbo/` (git-ignored); add `--force` to rerun. `turbo.json`'s `transit` task makes a change in `packages/shared` invalidate the cached results of the packages that import it.
Turbo filters environment variables: a new variable a dev server or build needs must be added to `turbo.json` (`passThroughEnv`, or `env` if it changes the output).

Patient app routes: `/` pick → confirm → saved, and `/join`. Any other path (including the old `/history` and `/check`) redirects to `/`.

## Push reminders (PWA + web push)
Recording a dose stores it and schedules a push to *that patient's* devices after `REMINDER_DELAY_MS` (default 30 minutes).
Recording a pain reading cancels that patient's pending reminders. The notification's "In 10 min" action (Android/desktop) snoozes via the server.

**Doses can't be recorded at the moment:** the patient app's prototype dose panel has been removed (patients don't manage doses), and the staff dose screen is the next step. Until then no reminders are scheduled. Reminders can be turned on from the prompt on the main screen (allow notifications).

Requirements and caveats:
- Push needs **HTTPS** (localhost is exempt). To try it on a phone, serve over HTTPS (e.g. a tunnel or deployment).
- **iPhone (iOS 16.4+)**: the app must be added to the Home Screen first, then opened from there. Set `VAPID_SUBJECT` to a real `mailto:` or `https:` contact (not localhost) or Apple rejects the push.
- Server state (per-patient records, the staff list of patients, subscriptions, pending reminders, VAPID keys, the staff and admin keys) lives in `apps/server/data/` (git-ignored). Override with `DATA_DIR`, `PORT`, `REMINDER_DELAY_MS`, `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `STAFF_KEY`, `ADMIN_KEY`.
- No real patient authentication yet: the patient ID is the only credential. Not safe to expose publicly as-is.

## Management app
http://localhost:5175 is the central place where patients are added and deleted. It asks once per device for the **admin key**, a second shared secret, separate from the staff key (locally `ADMIN_KEY`, or else generated into `apps/server/data/admin-key.txt`; the server prints it when it starts). It is one page: the list of patients with an **Add patient** button.
- A patient has a server-made `id` (never shown), an optional **bed** (e.g. `12`, shown to staff as “Bed 12”), a **display ID** (shown to staff, e.g. a bed or room; 1–40 characters; unique, ignoring case and spacing; not the patient's name) and an optional **description** (up to 200 characters). Rules: `parseDisplayId`, `parseDescription`, `displayIdKey` in `packages/shared/src/domain/patient.ts`. The server enforces uniqueness atomically (in DynamoDB with a `DISPLAYID#<key>` item written in the same transaction as the patient) and answers 409 for a display ID in use.
- **Delete** asks for confirmation, then removes the patient and all their data (readings, doses, pending reminders, push subscriptions, unused invite codes). Their phone gets 401 and returns to the join screen; a code issued before the deletion can no longer link a phone. The display ID can then be used again.
- Patients saved locally before display IDs existed keep their old bed/room label as their display ID.

## Staff app
Open http://localhost:5173 for the patient app and http://localhost:5174 for the staff app. The staff app asks once per device for the **staff key**, one secret shared by all staff. Locally it is `STAFF_KEY`, or else generated into `apps/server/data/staff-key.txt`; the server prints it when it starts. The key is checked with the server before it is saved (localStorage `painStaff.key`), and a 401 later signs the device out.
Staff can't add or delete patients; that is done in the management app (above).

### Patient list and history
The list is the ward at a glance (`apps/staff/src/screens/Patients.tsx`, rules in `packages/shared/src/domain/ward.ts`): each card shows the latest pain, status (**Needs attention**: pain above 3 and no dose since; **Medicated**; **Comfortable**: 3 or below; or no readings / no phone linked yet), how long ago, the last medication and the bed. Patients needing attention come first; a banner counts them with today's average response time (pain above 3 to a dose within 60 min), and chips filter All / Needs attention / Pain > 3. The list reloads every 30 s and when the tab is shown again. Tapping a patient opens their pain history (`/patients/:id`: stats, spike, chart, effect by medication, timeline; computed by `packages/shared/src/domain/history.ts`). **Link phone** (on the list and the history screen) appears only until the patient's phone has joined (the server records `linkedAt` on the patient); after that staff can't link another phone.

### Logging a visit
On a patient's history screen, **+ Log visit** opens a sheet (`apps/staff/src/screens/LogVisit.tsx`): was medication given (Paracetamol, Morphine, Ibuprofen or Other with a name; amount with mg/g/ml; route oral/IV/IM/subcutaneous; picking a listed drug fills in its usual dose), the pain the patient reports at the visit (optional) and notes (optional). The staff number is asked once per device (`painStaff.number`) and shown as "RN 108 (you)"; with one shared staff key it labels the record, it doesn't prove who did it.
`POST /api/staff/patients/:id/visits` (rules: `parseVisit` in `packages/shared/src/domain/visit.ts`) stamps the visit with the server's time and stores: the pain as a reading marked with the staff number (shown as "Reported at visit"; it counts in the chart, stats and ward list, and cancels pending reminders like a patient's reading), then the medication as a dose with amount, unit, route and note (which schedules the reminder), or, if none was given, the visit itself ("Visit · no medication"). The visit id comes from the app, so saving again after a failure never stores it twice. Logged visits can't be edited or deleted yet.

### Linking a patient's phone
**Link phone** creates a **single-use invite code** (10 characters without look-alikes such as 0/O or 1/I, shown as `ABCDE-FGHJK`), valid for 24 hours. The staff app shows it as a QR code, a link (`<patient app>/join#CODE`) and the typed code; **Link phone** (list or history screen, only while no phone is linked) creates a new one (codes are never shown again, and older codes keep working until used or expired). The code is in the URL fragment, so it never reaches a server or its logs.
The patient scans the QR code (or opens the patient app and types the code, which is also the way on iPhone, where a Home Screen app does not share Safari's storage) and taps **Connect**. `POST /api/join` uses the code up and returns the patient id, which the phone keeps (`painApp.patientId`). Phones no longer create their own ids: patient endpoints answer 401 to any id staff did not add, and on 401 the app forgets the id and shows the join screen (unsent readings are kept, not dropped).
The staff app puts the patient app's address in links and QR codes: `VITE_PATIENT_APP_URL` at build time, else the same host on port 5173. To try it with a real phone on the same Wi-Fi, run the two web apps on your network address and open the staff app by that address (e.g. http://192.168.1.20:5174), so its QR codes point at an address the phone can reach:

    npm run dev:api
    npm run dev -w @paincheck/patient -- --host
    npm run dev -w @paincheck/staff -- --host

## POC decisions
- Each linked phone acts as one patient. The patient id (UUID, made by the server when staff add the patient, kept in localStorage as `painApp.patientId`) is sent as the `x-patient-id` header. The server keys all data (readings, doses, push subscriptions, reminders) by it, so patients never see or notify each other. The ID is a bearer secret: anyone holding it can use that patient's data. Clearing browser data unlinks the phone; staff then create a new code.
- Readings and doses live on the server (DynamoDB / local JSON file). The patient app only sends readings: one made offline waits in an outbox in localStorage and is sent when the connection returns (each reading has a client-made id, so retries never duplicate). Nothing else is kept on the phone; history cached by older versions (`painApp.cache.v1:*`) is deleted on start.
- History stats (for the coming staff history screen), spike, and per-drug effect are computed from stored data (`packages/shared/src/domain/history.ts`), using the prototype's rules (before ≤60 min, after ≤45 min, response window 60 min, acceptable ≤3).
- The in-app lock screen is a demo of the notification; the real one comes from web push.
- Language (EN/PL) is shared via `painApp.lang`.

## Server layout
`apps/server/src/router.ts` is the framework-free API. Management routes (`/api/admin/*`: `GET` and `POST /api/admin/patients`, `DELETE /api/admin/patients/:id`) require the `x-admin-key` header; staff routes (`/api/staff/*`: `GET /api/staff/patients`, `POST /api/staff/patients/:id/invite`, `GET /api/staff/patients/:id/history`) require `x-staff-key`. Each answers 503 when its key is not configured. `POST /api/join` (invite code → patient id) and `GET /api/push/key` are public. Every other endpoint requires the `x-patient-id` of a patient staff added (`POST /api/readings`, `/api/push/*`, `POST /api/reminders/snooze`; a patient can't read history or record doses). `app.ts` (Express, local) and `lambda.ts` (AWS) are thin adapters over it. Storage is the per-patient `Repo` interface (`repo.ts` JSON file locally, `dynamo.ts` on AWS). `ReminderService.fire()` waits until a reminder is due, atomically claims it, then sends, so cancel and snooze work and duplicate invocations can't double-send. Deployment: see `infra/README.md`.
