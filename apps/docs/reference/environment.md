# Environment variables

MedCore reads all environment variables from one ignored file at the repository root, `.env`. The tracked `.env.example` contains defaults that work for local development, so the file needs no edits to start the app. Create it once with:

```sh
cp -n .env.example .env
```

`cp -n` leaves an existing `.env` untouched. `BETTER_AUTH_SECRET`, `EMR_ENCRYPTION_KEY`, and `POSTGRES_PASSWORD` contain throwaway development values, not secrets. Replace them before any shared or production use.

## How values are loaded

The same `.env` feeds every part of the project:

- `apps/web/scripts/run.ts` and `apps/api/scripts/run.ts` load it before starting their servers.
- `packages/db/drizzle.config.ts` loads it for Drizzle Kit commands.
- Docker Compose reads it for `${VAR}` interpolation in `compose.yaml`.

The launchers and Drizzle Kit use `process.loadEnvFile`, which does not replace variables that are already set. Shell values therefore win over `.env`:

```sh
API_PORT=9000 vp run dev
```

A shell value is not written back to the file.

## How values are validated

The root `scripts/env/` tool validates the file before a command starts. The rules live in `scripts/env/schema.ts`, and each command checks only the groups it needs:

| Commands                                                                                   | Groups       |
| ------------------------------------------------------------------------------------------ | ------------ |
| `vp run dev`, `vp run build`, `vp run preview`                                             | `api`, `web` |
| `vp run db generate`, `migrate`, `push`, `pull`, `studio`, `check`, `upgrade`               | `db`         |
| `vp run db up`, `vp run docker:up`                                                          | `docker`     |
| `vp run db seed`                                                                             | `db`, `docker` |

The rules are:

- Ports are whole numbers from 1 to 65535.
- `NUXT_API_ORIGIN` and `BETTER_AUTH_URL` are `http` or `https` URLs.
- `DATABASE_URL` is a `postgres://` or `postgresql://` URL.
- `BETTER_AUTH_SECRET` is at least 32 characters.
- `EMR_ENCRYPTION_KEY` is a base64 string that decodes to exactly 32 bytes.
- `POSTGRES_PASSWORD` is at least 16 characters, because the Docker stack rejects shorter values.
- `POSTGRES_USER` and `POSTGRES_DB` are not empty.

An invalid or missing required value stops the command before any server, tool, or container starts. A missing `.env` is allowed only when the shell supplies the required values.

Package-qualified scripts, such as `vp run '@medcore/web#dev'`, skip this validation. The launchers still load `.env` and check their own port, but other required values can fail later.

## Local development and preview ports

### `WEB_DEV_PORT`

The port for the Nuxt development server started by `vp run dev`. Default: `5173`.

The web launcher passes this port to Nuxt with `--strictPort`, so an occupied port fails the start instead of silently choosing another one. Keep the port in `BETTER_AUTH_URL` the same while using authentication locally.

### `WEB_PREVIEW_PORT`

The port for the Nuxt preview server that serves the last build. Default: `4173`. `vp run preview` builds first, then starts this server.

`WEB_DEV_PORT` and `WEB_PREVIEW_PORT` can differ, but `BETTER_AUTH_URL` can match only one address at a time. Update it to the address you actually open.

### `API_PORT`

The port for the API server in its `dev`, `preview`, and `start` modes. Default: `8000`.

When this changes, update `NUXT_API_ORIGIN` to the same port. The two preview servers do not need matching ports.

## Web app

### `NUXT_API_ORIGIN`

The HTTP or `https` URL where the web server sends `/api/**` requests. Default: `http://localhost:8000`.

Nuxt exposes it as the `apiOrigin` runtime config value. The handler in `apps/web/server/api/[...path].ts` proxies each request to this origin, so only the web server connects to the API; the browser does not see this URL. Keep the port in sync with `API_PORT`.

The Docker stack sets this value to `http://api:8000` inside the web container. The value in your host `.env` is not used by the container.

## Authentication

### `BETTER_AUTH_URL`

The public origin of the web app as the browser sees it, including the scheme and port. Default: `http://localhost:5173`.

Better Auth uses it as its `baseURL` and as the only trusted origin. Cookies, callbacks, redirects, and origin checks depend on this value, so it must match the address you open in the browser exactly.

- Local development: `http://localhost:5173`, or the port in `WEB_DEV_PORT`.
- Docker stack: `http://localhost:3000`, or the port in `WEB_PORT`.

One file serves both modes, so change this value when switching between them.

### `BETTER_AUTH_SECRET`

The secret Better Auth uses to sign and encrypt its data. Default: the development value in `.env.example`, `0sDgqXsAX6bE8HZhAZU2cgyxiZadAiDq`.

The value in `.env.example` is public and must not be used for anything shared or deployed. Replace it with:

```sh
openssl rand -base64 32
```

Use `openssl rand -hex 32` instead for the Docker stack. Either form is at least 32 characters.

Keep the secret stable. Changing it invalidates existing sessions and signs users out.

### `EMR_ENCRYPTION_KEY`

The base64-encoded 32-byte key that encrypts medical record notes at rest with AES-256-GCM. The API requires it for every environment that writes or reads notes. Default: the development value in `.env.example`, which is public and must not be used for anything shared or deployed. Replace it with:

```sh
openssl rand -base64 32
```

The value must decode to exactly 32 bytes. The Docker stack passes it to the API container from `.env`.

Keep the key stable. Changing it makes existing encrypted notes unreadable; restore the previous key to read them again. Only the API needs the key; the web app, database, and seed do not read it.

## PostgreSQL

The PostgreSQL container uses these values from `compose.yaml`. Drizzle Kit and the API reach the database through `DATABASE_URL`.

The official PostgreSQL image reads `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `POSTGRES_DB` only when it initializes an empty data volume. Changing them later does not change an existing database. Do not delete the volume to fix a mismatch; back up the data first, as described in [Run with Docker](../guide/docker.md).

### `POSTGRES_USER`

The PostgreSQL user created with the database. Default: `medcore`.

### `POSTGRES_PASSWORD`

The password for `POSTGRES_USER`. Default: `88b371bd09f9fe6e`.

It must be at least 16 characters. The development default is public, so replace it with `openssl rand -hex 32` before any shared or production use. The value is embedded in `DATABASE_URL`, so hexadecimal output avoids URL escaping.

### `POSTGRES_DB`

The database name created with the container. Default: `medcore-db`.

### `POSTGRES_PORT`

The host port mapped to the PostgreSQL container. Default: `5432`.

The mapping is bound to `127.0.0.1`, so the database is not exposed to other machines. Change this if the port is already in use, and update the port in `DATABASE_URL` to match.

### `DATABASE_URL`

The PostgreSQL connection string used by Drizzle Kit and the API. Default: `postgres://medcore:88b371bd09f9fe6e@127.0.0.1:5432/medcore-db`.

The value must match `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, and `POSTGRES_PORT`. Keep it in sync whenever one of them changes.

The Docker stack does not use the host and port from this value. `compose.yaml` builds its own connection string that points to the `db` service on `db:5432` inside the Compose network.

## Docker stack

### `WEB_PORT`

The host port that the Docker stack publishes the web app on. Default: `3000`.

The port is bound to `127.0.0.1`. The web container always listens on port `3000` internally; `WEB_PORT` changes only the host side. Set `BETTER_AUTH_URL` to the same address, for example `http://localhost:3000` when `WEB_PORT=3000`.

This variable has no effect on local development, which uses `WEB_DEV_PORT` instead.

The API container listens on port `8000` internally, so `API_PORT` applies to local API runs only. Compose points the web container at `http://api:8000` and does not pass `API_PORT` to the API container.
