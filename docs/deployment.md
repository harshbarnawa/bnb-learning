# Deployment plan

Vercel serves the Vite frontend. With the repository root as build root, install using npm install, build using npm run build -w @bnb/web, and publish apps/web/dist. The current landing page is a development preview only.

Render is the planned host for Express and background jobs. A separately provisioned PostgreSQL instance and Redis service are needed. No cloud database or API is provisioned by this configuration.

When connecting the frontend to the deployed API, use a public API base URL and server-side authorization, with a restricted allowed origin and reviewed cookie/CSRF settings. Never put DATABASE_URL, OAuth secrets or payment secrets in Vite environment variables. Runtime verification requires an isolated runner, not the Vercel frontend.

Review CI before promoting a complete release. The initial preview must not be marketed as a working learning platform.
