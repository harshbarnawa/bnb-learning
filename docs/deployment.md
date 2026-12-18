# Deployment and release checklist

## Architecture
Vercel hosts the React/Vite frontend. Same-origin requests to /api/v1 are routed to the Render Express API after its actual HTTPS URL is known. PostgreSQL stores accounts, curriculum, progress, payments and runtime job records. Redis/BullMQ is not required by the current implementation.

## Demo hosting (Render)
The root render.yaml Blueprint defines an isolated free-tier API and PostgreSQL database in Singapore. **Free PostgreSQL expires after 30 days and free web services sleep. Do not use this temporary database for real students or payments.** Use a durable approved database with backup and restore procedures before launch. Review the exact workspace, resources and charges before applying a plan. No paid resources are approved by default. The API uses the database's private connection string; no external DB allowlist is enabled. The Blueprint keeps payment and runtime verification flags disabled.

After verifying render.yaml is on main, the Render Blueprint is available at https://dashboard.render.com/blueprint/new?repo=https://github.com/harshbarnawa/bnb-learning . Review it before Apply. The build uses npm install --include=dev, Prisma generation and API typechecking. Startup applies committed migrations and idempotent seed before listening; do not reset a hosted database. Render health check: /api/v1/ready.

## Vercel configuration
Reuse the existing bnb-learning project linked to GitHub, repository root as build root, Node 22, npm install, npm run build -w @bnb/web, apps/web/dist. After the backend is actually deployed, commit a rewrite /api/v1/:path* to its HTTPS origin (matching path). never guess the backend host. External rewrite caching must remain disabled, API returns Cache-Control: no-store. WEB_ORIGIN is the exact frontend origin (https://bnb-learning.vercel.app for this project's domain); preview deployments are not authorized to write production data by default. Keep deployment protection settings unless the owner approves changes.

## Verify
1. GET /api/v1/health for liveness; GET /api/v1/ready tests DB schema connectivity. Test both direct backend and same-origin frontend.
2. Compare deployed SHA and CI run; check error logs.
3. Hosted browser smoke: synthetic test signup, sign in/out, profile update, free project enrollment, generate repository proof, premium access denial, student blocked from admin. CI browser tests use disposable DB only.
4. For admin, intentionally grant role to an existing local or authorized hosted account using npm run admin:grant -w @bnb/api -- <id> --confirm. No public grant endpoint or default admin password.
5. Before launch, verify backups/restore, monitor health and usage, and review security and privacy.

## View and learn PostgreSQL
Local: configure packages/db/.env for your local database, run npm exec -w @bnb/db -- prisma studio and open its printed URL. pgAdmin or psql can connect with the local compose values. Render: select the correct database in the dashboard, use Connect. Keep credentials private. The demo DB is internal only; if a trusted operator needs pgAdmin external access, allow only their own IP temporarily with TLS and remove the entry afterward. Never put DATABASE_URL into Vite or Git.

## Limits before a public launch
- React Starter Workshop has one supported static-evidence task. Existing larger curricula require functional checker templates to verify all tasks; do not market them as fully verified.
- Static proof checks source evidence, not behavior. Runtime worker requires separate sandbox credentials, spending limit, and live isolation smoke test.
- Payments disabled; pricing, test-mode/live confirmation, refunds/disputes, recurring billing, tax and fulfillment policy need decisions.
- Password/session implementation is usable for demonstration; email verification, account recovery, OAuth/MFA, scaled rate limiting, formal security review, privacy and data retention, durable monitoring and future AI support are pending.
- The API trusts one hosting proxy only when TRUST_PROXY_HOPS=1; verify proxy chain in deployment. Vercel adds browser security headers and production cookies use Secure/HttpOnly/SameSite=Lax with host scope.

Automated tests do not prove external payment or sandbox behavior, nor do they guarantee a real hosted deployment. Do not use real student data on free demo infrastructure.
