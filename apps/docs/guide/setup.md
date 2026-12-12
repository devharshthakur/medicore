# Local development setup

Run the web app and API with hot reload on your machine, with PostgreSQL in Docker. To run the whole stack in containers, see [Run with Docker](./docker.md).

## Prerequisites

- Node.js `26.15.0` and [Vite+](https://viteplus.dev/guide/), which provides the `vp` command. The workspace uses pnpm `12.28.0`.
- Docker with Compose, for PostgreSQL.

Run commands from the repository root.

## Install dependencies

Create the local environment file without overwriting an existing one:

```sh
vp install
cp -n .env.example .env
```

The example file contains local development defaults. See [Environment variables](../reference/environment.md) for variable purposes, validation rules, and Docker settings. Shell environment values override `.env`.

## Start the apps

Start PostgreSQL, apply database migrations, then start the web app and API:

```sh
docker compose up -d db
vp run db:migrate
vp run dev
```

Open the web app at `http://localhost:5173`. The API runs at `http://localhost:8000`. The API health route is available at `/api/db/health` through the web app's `/api` proxy.

## Demo data

To sign in with ready-made accounts instead of registering your own, reset the local database to the demo state:

```sh
vp run demo:seed --reset medcore-db
```

Replace `medcore-db` with the database name from `DATABASE_URL` in your `.env`. The command verifies it is targeting the local Compose database, starts the PostgreSQL service, erases all data in that database, reapplies the migrations, and creates one verified fictional hospital plus verified demo accounts for all nine roles (including `demo@medcore.local` for patient and `superadmin@medcore.local` for Super Admin, sharing `MedCore-Demo-2026`), clinical master data, and a few appointments. It does not start the app and does not implement clinical workflows.

Before 1.0, a feature that changes the schema updates its Drizzle migration and the affected fixtures in `seed/`; it does not add a data migration for previously seeded rows. Reset the database after a schema change to get the updated demo data. After 1.0, feature changes include data migrations for existing data. Docker follows the same rule: it seeds only on the first boot of an empty volume and never resets a restarted database.

Every run permanently erases the target database. Back up anything you want to keep first; see `seed/README.md` in the repository for credentials, safety rules, and recovery guidance.

## Run project checks

```sh
vp run lint
vp run typecheck
vp run typecheck:scripts
vp run db:check
vp run format:check
```

There is no test runner configured in the workspace.
