# Local setup

Use this guide to work on MedCore locally. The web app and API run with hot reload, while PostgreSQL runs in Docker. To run the full stack in containers instead, see [Run with Docker](./docker.md).

## Before you start

Install the following:

- Node.js `26.13.1` and pnpm `12.22.0` (the versions in the root `package.json`).
- [Vite+](https://viteplus.dev/guide/), which provides the `vp` command.
- Docker with Compose, for PostgreSQL.
- `openssl`, to generate secrets.

Run the commands below from the repository root.

## Install and configure

Install dependencies and create your local environment file. The copy command leaves an existing `.env` untouched.

```sh
vp install
cp -n .env.example .env
```

Open `.env` and set `BETTER_AUTH_SECRET` to the output of:

```sh
openssl rand -base64 32
```

The example database password is for local development only. If you change `POSTGRES_PASSWORD`, also change the password in `DATABASE_URL`. The URL must match `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, and `POSTGRES_PORT`. You can generate a hexadecimal password with `openssl rand -hex 32`.

For local development, `BETTER_AUTH_URL` should match the web address, normally `http://localhost:5173`. Shell environment variables override values in `.env`.

You can also change these defaults in `.env`:

| Variable | Default | Purpose |
| --- | --- | --- |
| `WEB_DEV_PORT` | `5173` | Web development server port |
| `API_PORT` | `8000` | API server port |
| `NUXT_API_ORIGIN` | `http://localhost:8000` | API address used by the web server |

Keep `NUXT_API_ORIGIN` in sync with `API_PORT` if you change the API port.

## Start the app

Start PostgreSQL, apply the database migrations, and start both apps:

```sh
docker compose up -d db
vp run db:migrate
vp run dev
```

Open the web app at `http://localhost:5173`. The API runs at `http://localhost:8000`. These addresses change if you change the ports.

## Run checks

From the repository root, you can run:

```sh
vp run lint
vp run typecheck
vp run typecheck:scripts
vp run db:check
vp run format:check
```
