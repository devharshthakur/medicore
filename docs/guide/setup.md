# Local development setup

Run the web app and API with hot reload on your machine, with PostgreSQL in Docker. To run the whole stack in containers, see [Run with Docker](./docker.md).

## Prerequisites

- Node.js `26.13.1` and [Vite+](https://viteplus.dev/guide/), which provides the `vp` command. The workspace uses pnpm `12.22.0`.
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

## Run project checks

```sh
vp run lint
vp run typecheck
vp run typecheck:scripts
vp run db:check
vp run format:check
```

There is no test runner configured in the workspace.
