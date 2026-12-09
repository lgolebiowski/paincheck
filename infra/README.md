# Pain check — AWS infrastructure (CDK, TypeScript)

Region `eu-central-1`. One stack, `PaincheckStack`:

- **Three sites**, each its own private **S3** bucket (via CloudFront OAC) + **CloudFront** distribution: the patient app (`SiteUrl`), the staff app (`StaffSiteUrl`) and the management app (`AdminSiteUrl`). Extension-less paths rewrite to `index.html` (SPA routes). The staff site also gets a `config.json` with the patient site's address, for invite links and QR codes.
- **CloudFront `/api/*` → Lambda Function URL** on every site, so each app calls same-origin `/api`. CloudFront adds an `x-origin-verify` secret header which the Lambda checks.
- **Lambda** (Node 22, arm64) running `apps/server/src/lambda.ts`, and a **DynamoDB** on-demand table (per patient: readings, doses, push subscriptions, pending reminders; plus the shared VAPID keys).
- **Secrets Manager**: the staff key and the admin key, generated on first deploy, readable only by the Lambda. Read one with `aws secretsmanager get-secret-value --secret-id <StaffKeySecretArn or AdminKeySecretArn from the outputs> --query SecretString --output text`. A changed key reaches the Lambda as its containers are replaced (deploy again to force it).

## Reminder timing
`reminderDelaySeconds` (default **20**) is the dose → push delay. The Lambda that handles a dose invokes *itself* asynchronously; that invocation sleeps until due, re-checks DynamoDB (so cancel/snooze win), then sends. Because it sleeps inside Lambda, the stack refuses delays over 45 s. For the real 30-minute delay, replace the self-invoke with EventBridge Scheduler.

## Commands
Install once from the repo root (`npm install`; this is a workspace of the monorepo, with a single root lockfile). Then, in `infra/`:

    npm test                # CDK assertions
    npm run synth           # builds the three web apps (via turbo, cached), then synthesizes
    npx cdk bootstrap       # once per account/region
    npm run deploy          # -c reminderDelaySeconds=20 -c vapidSubject=mailto:you@example.com
    npm run destroy         # POC: also deletes the table and bucket contents

## Caveats
- **Patient isolation, not authentication.** Data is partitioned by a secret per-device patient ID (`P#<id>` partition key), so one patient's requests can only reach their own partition. There are no logins yet, and anyone with the URL can still create a patient and log doses for themselves. The origin header only stops people hitting the Function URL directly, and it is visible in the CloudFormation template.
- The Function URL is public (`AuthType NONE`): CloudFront OAC cannot sign browser POSTs without a client-computed body hash.
- The **VAPID private key is stored in the DynamoDB table** (created on first use). Move it to Secrets Manager before real use.
- iOS push needs `vapidSubject` set to a real `mailto:`/`https:` contact (default is `https://localhost`, which Apple rejects), plus the app added to the Home Screen.
- The Lambda is bundled with the repo root as the esbuild project root and the root `package-lock.json`; the sites deployed are `apps/patient/dist`, `apps/staff/dist` and `apps/admin/dist`.
- **Keep `vapidSubject` when redeploying**: the deploy sets the Lambda's `VAPID_SUBJECT` from `-c vapidSubject=…` and falls back to `https://localhost` (which Apple rejects).
- `infra/.origin-secret` is generated on first synth and git-ignored; keep it if you redeploy from another machine (or set `ORIGIN_SECRET`).
- Default behavior caches nothing (so `sw.js`/`index.html` are always fresh); `/assets/*` is cached long. Price class 100 (EU/US/Canada edges).
