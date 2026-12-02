# Pain check — POC

Vite + React + TypeScript port of the `paincheck_figma` prototype.

## Repository layout
An npm workspaces monorepo; [Turborepo](https://turborepo.com) runs tasks across the packages and caches their results.

| Package | Path | What it is |
|---|---|---|
| `@paincheck/patient` | `apps/patient` | The patient PWA (Vite + React): pain check, history, push reminders. |
| `@paincheck/server` | `apps/server` | The API: framework-free router with Express (local) and Lambda (AWS) adapters. |
| `@paincheck/shared` | `packages/shared` | Domain types and pure logic (pain scale, history computation, sample data). Imported as TypeScript source (`@paincheck/shared/domain/<module>`); no build step. |
| `@paincheck/infra` | `infra` | AWS CDK stack. See `infra/README.md`. |

Run everything from the repo root:

    npm install
    npm run dev        # web on :5173 (proxies /api) + reminder server on :8787
    npm run dev:web    # or just one of them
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
- Server state (per-patient records, subscriptions, pending reminders, VAPID keys) lives in `apps/server/data/` (git-ignored). Override with `DATA_DIR`, `PORT`, `REMINDER_DELAY_MS`, `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.
- No real authentication yet: the patient ID is the only credential, and the staff panel is still inside the patient app (a separate staff app with a shared staff key and invite links is planned). Not safe to expose publicly as-is.
- The server now stores clinical data (readings, doses) per patient.

## POC decisions
- Each app instance is its own patient. On first open it creates a random ID (UUID, `painApp.patientId` in localStorage) sent as the `x-patient-id` header. The server keys all data (readings, doses, push subscriptions, reminders) by it, so instances never see or notify each other. The ID is a bearer secret: anyone holding it can use that patient's data. Clearing browser data means a new, empty patient.
- Readings and doses live on the server (DynamoDB / local JSON file) and are cached in localStorage. Changes made offline wait in an outbox and are sent when the connection returns (each record has a client-made id, so retries never duplicate). A new patient starts empty; "Load sample data" on History fills it with the prototype's 16–19 Nov 2026 data.
- Doses are normally given by staff; the History screen has a prototype-only "Staff: record a dose" panel so the loop is demonstrable.
- History stats, spike, and per-drug effect are computed from stored data (`packages/shared/src/domain/history.ts`), using the prototype's rules (before ≤60 min, after ≤45 min, response window 60 min, acceptable ≤3).
- The in-app lock screen is a demo of the notification; the real one comes from web push. Patient details on History are hard-coded sample text.
- Language (EN/PL) is shared via `painApp.lang`.

## Server layout
`apps/server/src/router.ts` is the framework-free API (every endpoint but `GET /api/push/key` requires `x-patient-id`; main routes: `GET/PUT /api/data`, `POST /api/readings`, `POST /api/doses`, `/api/push/*`, `POST /api/reminders/snooze`); `app.ts` (Express, local) and `lambda.ts` (AWS) are thin adapters over it. Storage is the per-patient `Repo` interface (`repo.ts` JSON file locally, `dynamo.ts` on AWS). `ReminderService.fire()` waits until a reminder is due, atomically claims it, then sends, so cancel and snooze work and duplicate invocations can't double-send. Deployment: see `infra/README.md`.
