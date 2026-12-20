# Deployment and release checklist

## Architecture
Vercel hosts the React/Vite frontend. Same-origin requests to /api/v1 are routed to the deployed Render Express API. PostgreSQL stores accounts, curriculum, progress, payments and runtime job records. Redis/BullMQ is not required by the current implementation.

## Free-tier beta hosting (Render + Neon)
Provision a Neon PostgreSQL project on the Free plan (no fixed 30-day expiration). Choose a supported region close to the Render Singapore service. Use its dedicated application database and direct TLS connection string for this small single-process deployment, with `sslmode=require` and a conservative Prisma `connection_limit=5` query parameter. Direct connections support migration deployment; do not expose the connection string in the repo, frontend, chat, screenshots, or logs. Neon scales compute to zero when idle, while storing the data. Track monthly compute, storage, and network quotas in the Neon console; exceeding them can interrupt access. Free tiers and their limits may change. Take periodic encrypted logical database backups and verify restoration; do not promise indefinite uptime or retention.

The root render.yaml Blueprint defines only a free Express service in Singapore. It deliberately does not provision Render PostgreSQL, which expires after 30 days. Check the workspace, resources, and $0 plan before applying. Supply the Neon connection string as the secret DATABASE_URL, and keep live payment/runtime flags disabled. No paid resources are approved. Render free services sleep when idle and can take time to start.

After verifying render.yaml is on main, review the Render Blueprint at https://dashboard.render.com/blueprint/new?repo=https://github.com/harshbarnawa/bnb-learning before Apply. The build uses npm install --include=dev, Prisma generation and API typechecking. Startup applies committed migrations and idempotent seed before listening; do not reset the hosted database. The platform health check uses /api/v1/health (process only), so health probes do not repeatedly wake and consume the external database compute allowance. Verify /api/v1/ready manually or from an actual client; avoid frequent synthetic keep-alive polling.

## Vercel configuration
Reuse the existing bnb-learning project linked to GitHub, repository root as build root, Node 22, npm install, npm run build -w @bnb/web, apps/web/dist. The committed rewrite sends /api/v1/:path* to https://bnb-learning-api-zwbe.onrender.com/api/v1/:path*. Never guess the backend host when changing the service. External rewrite caching must remain disabled, API returns Cache-Control: no-store. WEB_ORIGIN is the exact frontend origin (https://bnb-learning.vercel.app for this project's domain); preview deployments are not authorized to write production data by default. Keep deployment protection settings unless the owner approves changes. Vercel Hobby is for personal/non-commercial use only. Keep this a non-commercial portfolio/beta with payments disabled; a paid commercial launch requires a hosting plan permitted for that use.

## Verified free-tier deployment (18 Dec 2026)
- Frontend: https://bnb-learning.vercel.app
- Backend: https://bnb-learning-api-zwbe.onrender.com
- Database: Neon project bnb-learning, branch production, database bnb_learning (PostgreSQL 16, Singapore). Connection secrets are configured on Render only.
- Initial Render deployment went Live; all six migrations completed, 18 tables present including migration history, and curriculum seeded.
- Vercel same-origin /api/v1/ready returned ready; browser catalog displayed seeded free and premium projects and guest enrollment opened sign-in. Accounts have not yet been created on the hosted database. End-to-end authenticated hosted verification and operator grant still pending.
- Postman: import the repo collection and use https://bnb-learning.vercel.app/api/v1 as the API base if the variable expects the /api/v1 suffix (check collection variable). Use a synthetic account and retain cookies in Postman; never add hosted credentials or live payment data to Git.

## Verify
1. GET /api/v1/health for liveness; GET /api/v1/ready tests DB schema connectivity. Test both direct backend and same-origin frontend.
2. Compare deployed SHA and CI run; check error logs.
3. Hosted browser smoke: synthetic test signup, sign in/out, profile update, free project enrollment, generate repository proof, premium access denial, student blocked from admin. CI browser tests use disposable DB only.
4. For admin, intentionally grant role to an existing local or authorized hosted account using npm run admin:grant -w @bnb/api -- <id> --confirm. No public grant endpoint or default admin password.
5. Before launch, verify backups/restore, monitor health and usage, and review security and privacy.

## View and learn PostgreSQL
Local: configure packages/db/.env for your local database, run npm exec -w @bnb/db -- prisma studio and open its printed URL. pgAdmin or psql can connect with the local compose values. Hosted: open the Neon Console, choose the BNB Learning project, and use Tables or the SQL editor to view data. For pgAdmin/psql use connection details from Neon Connect (TLS required). For Prisma Studio use a private local environment variable temporarily; do not edit production student data casually. Limit authorized access, keep credentials private, and never put DATABASE_URL into Vite or Git.

## Limits before a public launch
- React Starter Workshop has one supported static-evidence task. Existing larger curricula require functional checker templates to verify all tasks; do not market them as fully verified.
- Static proof checks source evidence, not behavior. Runtime worker requires separate sandbox credentials, spending limit, and live isolation smoke test.
- Payments disabled; pricing, test-mode/live confirmation, refunds/disputes, recurring billing, tax and fulfillment policy need decisions.
- Password/session implementation is usable for demonstration; email verification, account recovery, OAuth/MFA, scaled rate limiting, formal security review, privacy and data retention, durable monitoring and future AI support are pending.
- The API trusts one hosting proxy only when TRUST_PROXY_HOPS=1; verify proxy chain in deployment. Vercel adds browser security headers and production cookies use Secure/HttpOnly/SameSite=Lax with host scope.

Automated tests do not prove external payment or sandbox behavior, nor do they guarantee a real hosted deployment. Do not use real student data or enable paid features until security, privacy, backups, and hosting suitability have been reviewed.


## GitHub verification credentials
The verifier prefers an optional GITHUB_VERIFIER_TOKEN (fine-grained public-read token), otherwise uses the existing backend-only GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET OAuth app credentials for GitHub public-data reads. If neither credential is configured, calls depend on the shared unauthenticated rate limit. Never commit secret values; rotate credentials before expiry. Learners add their public enrollment proof once, push the default branch, and verify the latest immutable commit; manual SHA input is no longer necessary. Verify a real enrolled task before declaring hosted verification working.
