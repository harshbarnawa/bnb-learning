# Local development and testing

Current foundation: this is not yet a complete application.

## Prerequisites
Node.js 22 (at least 22.16), npm, Git, Docker Desktop and optionally Postman or pgAdmin.

From repository root:
```sh
npm install
docker compose -f infra/compose.yaml up -d
```

Copy the root .env.example to packages/db/.env locally (on PowerShell: Copy-Item .env.example packages/db/.env). Do not commit the copied file. These are local-only sample credentials. For a hosted database, use the provider's secret connection string in the backend environment.

Validate schema and initialize an empty disposable development database:
```sh
npm run db:validate
npm run db:generate
npm exec -w @bnb/db -- prisma migrate dev --name init
npm exec -w @bnb/db -- prisma studio
```
The migration command is for local development; a reviewed migration history must be committed before production. Do not run migrate dev against production.

Prisma Studio prints its local URL (usually http://localhost:5555). View the tables and inspect rows. pgAdmin or psql can also connect to local PostgreSQL at localhost:5432, database bnb_learning, user bnb, password from the local compose configuration. Do not expose local database ports publicly.

Run in separate terminals:
```sh
npm run dev:api
npm run dev:web
```
API: http://127.0.0.1:4000. Web: Vite prints the URL, normally http://localhost:5173.

## Postman
Import postman/BNB-Learning.postman_collection.json. Its baseUrl defaults to the local API. Run Health and Unknown route. Future endpoints will be added with their authentication requirements and expected status codes. Never export real tokens, passwords or production data into the public repo.

## Verification
```sh
npm test
npm run build
npm run db:validate
```
