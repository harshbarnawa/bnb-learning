# Local development and testing

Current foundation: this is not yet a complete application.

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
Import postman/BNB-Learning.postman_collection.json. Its baseUrl defaults to the local API. Run Health and Unknown route. Run the Auth lifecycle folder in order against a disposable local database. Postman automatically retains the session cookie; the collection uses local test-only credentials and the x-bnb-request header. Never export real tokens, passwords or production data into the public repo.

## Verification
```sh
npm test
npm run build
npm run db:validate
```

## Account implementation
The local Vite server proxies `/api` to Express. Open the frontend and create a test account with a unique email and username. Profile data is stored in PostgreSQL; passwords and session tokens are stored as hashes. Do not use real credentials for development testing. Email verification, OAuth and public account service deployment are pending.
