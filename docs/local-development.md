# Local development and testing

The repository contains the learning platform MVP. The local setup uses a disposable PostgreSQL database; hosted launch has additional validation and operational requirements.

## Prerequisites
Node.js 22 (at least 22.16), npm, Git, Docker Desktop and optionally Postman or pgAdmin.

From repository root:
```sh
npm install
docker compose -f infra/compose.yaml up -d
```

Copy .env.example to both .env (API) and packages/db/.env (Prisma) locally (PowerShell: Copy-Item .env.example .env; Copy-Item .env.example packages/db/.env). Do not commit the copied file. These are local-only sample credentials. For a hosted database, use the provider's secret connection string in the backend environment.

Validate schema and initialize an empty disposable development database:
```sh
npm run db:validate
npm run db:generate
npm exec -w @bnb/db -- prisma migrate deploy
npm run seed -w @bnb/db
npm exec -w @bnb/db -- prisma studio
```
The committed migration initializes a new database. For a previously initialized database, review migration history before applying it; do not reset a database containing real data. Use migrate dev only for authoring migrations locally.

Prisma Studio prints its local URL (usually http://localhost:5555). View the tables and inspect rows. pgAdmin or psql can also connect to local PostgreSQL at localhost:5432, database bnb_learning, user bnb, password from the local compose configuration. Do not expose local database ports publicly.

Run in separate terminals:
```sh
npm run dev:api
npm run dev:web
```
API: http://127.0.0.1:4000. Web: Vite prints the URL, normally http://localhost:5173.

## Postman
Import postman/BNB-Learning.postman_collection.json. Its baseUrl defaults to the local API. Run Health, Readiness and Unknown route. Run the Auth lifecycle folder in order against a disposable local database. Postman automatically retains the session cookie; the collection uses local test-only credentials and the x-bnb-request header. Never export real tokens, passwords or production data into the public repo.

## Verification
```sh
npm test
npm run build
npm run db:validate
npx playwright install chromium
npm run test:e2e
```
The browser tests register synthetic learners and an admin in a disposable database. Never point these tests at a hosted database with real users.

## Account implementation
The local Vite server proxies `/api` to Express. Open the frontend and create a test account with a unique email and username. Profile data is stored in PostgreSQL; passwords and session tokens are stored as hashes. Do not use real credentials for development testing. Email verification, OAuth and public account service deployment are pending.

## Runtime verification (optional)
The first runtime rule checks Todo App → Install dependencies. Verify Initialize React first, then commit package-lock.json and push the default branch. The backend verifies the linked public repo and commit, returns HTTP 202, and records a job. The task page polls the same authenticated task endpoint. No completion is awarded until the worker stores a pass.

The worker uses a dedicated ephemeral Vercel Sandbox, not the Express host. It checks the exact checkout, installs with lifecycle scripts disabled and registry-only egress, denies outbound network before running build and dev commands, checks the build artifact and localhost HTTP response, and stops the VM. It does not expose ports or inject DB/API secrets inside the VM. Browser interaction and console-error checks are not implemented yet.

Runtime is disabled by default to prevent unexpected costs and incomplete configuration. Before enabling it, configure a scoped Vercel token, team ID and project ID in a separate worker environment, review plan usage and budget, apply the migration, and set RUNTIME_VERIFICATION_ENABLED=true in both API and worker. Set a daily budget with RUNTIME_DAILY_JOB_LIMIT (default 8, max 50); each learner is limited to three submissions per rolling 24 hours. This is a job count cap, not a currency cap. Do not enter real credentials in Postman, source code or GitHub.

Run the worker separately:
```sh
npm run worker:runtime -w @bnb/api
```
The API must not receive the worker's sandbox token in production. The worker claims jobs from PostgreSQL with an expiring lease; queued jobs expire after 15 minutes. A failed or stale lease cannot grant rewards. The current CI mocks the sandbox adapter and tests actual job/reward transactions on disposable PostgreSQL. Run a controlled live sandbox smoke test before public activation.

## Rewards and redemption
Apply the latest migration, then run `npm run seed -w @bnb/db` to create draft examples. No merchandise price, stock or shipping promise is preconfigured; all seeded rewards are inactive. Subscription rewards can be published after configuring a paid plan, positive credit cost, duration and stock.

Every registration creates a STUDENT role. To grant administrator access, a trusted database operator may run the following against the intended database after checking the exact existing user ID from the account/Prisma Studio (never run for an arbitrary user):
```sh
npm run admin:grant -w @bnb/api -- <existing-user-id> --confirm
```
Admin-only endpoints:
- GET/POST /api/v1/admin/rewards — list drafts and create a catalog item.
- PATCH /api/v1/admin/rewards/:id — update title, description, creditCost, stock, active and current revision. Reward slug/kind remain fixed. Stock means unreserved available units.
- GET /api/v1/admin/redemptions — recent requests, without delivery details.
- GET /api/v1/admin/redemptions/:id — request details for authorized fulfillment.
- PATCH /api/v1/admin/redemptions/:id — REQUESTED → PROCESSING → FULFILLED (requires delivery/handover reference); cancellation from either nonterminal state refunds credits and restores stock.

For local testing only, create a small test reward, publish it with a positive credit cost and stock, sign in as a learner with verified credits, and use the Credit redemption Postman folder. POST /api/v1/redemptions requires the displayed credit cost, a unique request UUID, and delivery details. Retrying the same UUID returns the same request. The product price, stock and user credit balance are checked atomically in PostgreSQL. A student can cancel only while REQUESTED. GET /api/v1/redemptions and /api/v1/credits/history return up to 100 recent records for the current account.

Do not publish actual merchandise until shipping regions, inventory, sizing, redemption policy and fulfillment are confirmed. Delivery fields are private, not returned by public catalog or learner history, and cleared after cancellation or fulfillment. Production privacy/retention and delivery policy must be reviewed before launch. No real reward is mailed or delivered automatically. Use only synthetic test delivery data locally.

## Admin curriculum console
Sign in as an administrator using the explicitly granted local role described above. The sidebar exposes Admin dashboard only for ADMIN. The backend checks the current database role for every admin request. Registering a new account does not grant admin access.

In Curriculum, create a module, then a project draft with difficulty and access plan. Add and order phases/tasks; select a verification template, set XP, and save. The editor shows validation errors and warnings for the saved revision. Publishing requires a valid current revision and confirmation. Drafts are not listed in the public project catalog. New enrollments use the latest published version; old enrollments keep their immutable version and task IDs. The catalog refreshes when opened, focused, and approximately every 20 seconds.

Supported templates: GITHUB_REACT_SETUP (requires the committed React/Vite starter and repository proof) and VITE_RUNTIME (requires the setup task and enabled isolated runtime worker). NONE can be saved in a draft, but not published. One setup checker must be first, and at most one runtime task is allowed. Existing seeded curricula are preserved, including legacy tasks without checkers. Larger projects need additional functional checkers before a new draft is publishable; this prevents awarding completion for unverified requirements. Premium plans require active Plus or Pro membership.

Limits: 25 phases, 25 tasks per phase, 100 tasks overall, 500 XP per task, 256 KiB JSON request limit. A stale draft revision returns 409; close and reopen the editor to reload before saving again.

Admin Postman folder (use a disposable local DB and a local admin session):
- GET /api/v1/admin/overview
- GET/POST /api/v1/admin/modules
- GET/POST /api/v1/admin/projects
- POST /api/v1/admin/projects/:id/drafts — clone latest published curriculum.
- GET /api/v1/admin/versions/:id — complete curriculum and server-side publication checks.
- PUT /api/v1/admin/versions/:id — revision, difficulty, accessTier and ordered phases with task arrays.
- POST /api/v1/admin/versions/:id/publish — current revision; moves public pointer atomically.

The Rewards and Fulfillment admin tabs use the previously documented reward APIs. Set actual merchandise credit costs and inventory only after deciding fulfillment policy. No automatic shipping is enabled. Paid checkout is disabled by default.

## Subscriptions and payment checkout
Free accounts have access to free projects. Plus unlocks Plus projects; Pro unlocks both Plus and Pro. The database checks expiry on enrollment, roadmap, task proof, verification and reward completion. Expiry never deletes enrollments, XP, credits or badges. Renewing the same tier extends its previous end date; Plus and Pro passes have independent expiry windows (Pro access takes precedence). The pass is a one-time 30-day purchase, not recurring billing.

The operator sets approved INR prices in paise using PLUS_PRICE_PAISE and PRO_PRICE_PAISE. Blank or invalid values mean the plan cannot be purchased. Do not set live prices until all paid curriculum tasks have working verification templates and the price/refund policies are approved.

For an isolated test database only, configure Razorpay test API credentials and a webhook secret in server environment variables; never expose them to the frontend, commit them publicly, or use live credentials for a test. Set PAYMENTS_ENABLED=true and leave PAYMENTS_ALLOW_LIVE=false. In Razorpay Test Mode configure a payment_link.paid webhook targeting the public backend /api/v1/webhooks/razorpay endpoint. The hosted checkout opens on Razorpay; card/UPI credentials are never entered into BNB Learning. Do not use real money for tests. After completing test checkout, use Check payment in Subscriptions. The signed webhook also reconciles payment automatically. The backend fetches the provider's payment link and matches its reference, ID, amount, currency and paid status before issuing an idempotent grant. A payment intent is persisted before contacting the gateway. If the gateway response is lost, that checkout is retained until expiration rather than creating duplicate links. If a known pending link expires, check its payment status to release the pending checkout.

Routes:
- GET /api/v1/subscriptions/plans — public plan availability and configured price (paise).
- GET /api/v1/subscriptions/me — current plan and expiry for signed-in user.
- GET /api/v1/subscriptions/payments — own payment history.
- POST /api/v1/subscriptions/checkout — {plan, expectedAmount}; server checks current price. Disabled until configured.
- POST /api/v1/subscriptions/payments/:id/refresh — reconcile own pending payment.
- POST /api/v1/webhooks/razorpay — provider callback, authenticated by HMAC of exact raw bytes (no student-session header).

Admin reward editor now accepts subscriptionPlan (PLUS or PRO) and subscriptionDays (1–365). Subscription rewards use the existing credit redemption API without shipping; the debit, inventory decrement, grant and fulfilled audit event all commit together. A fulfilled digital reward cannot be cancelled. Merchandise retains the separate shipping/fulfillment workflow. The seeded Plus reward remains inactive until an admin configures inventory and credits.

Provider documentation: https://razorpay.com/docs/api/payments/payment-links/ and https://razorpay.com/docs/webhooks/validate-test/ . Test-key payments and webhook delivery require a real test account smoke test. CI uses mocked provider responses and disposable PostgreSQL. Refunds, disputes/chargebacks, recurring billing, merchant onboarding, tax and customer cancellation policy are not implemented. Do not enable live payments before those operational requirements, approved pricing, supported curriculum and end-to-end security review are complete. PAYMENTS_ALLOW_LIVE is an additional opt-in switch, not a launch recommendation.
