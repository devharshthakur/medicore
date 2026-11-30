# Local setup

This guid explains how you can setup MedCore development setup locally. To run the full stack in containers instead, see [Run with Docker](./docker.md).

## Before you start

Install the following:

- This project uses [Vite+](https://viteplus.dev/guide/) as its toolchain, with pnpm `12.22.0` as its package manager. Install Node.js `26.13.1` and Vite+, which provides the `vp` command.
- Docker with Compose, for PostgreSQL.
- `openssl`, to generate secrets.

Run the commands below from the repository root.

## Install and configure

Install dependencies and create your local environment file. The copy command leaves an existing `.env` untouched.

```sh
vp install
cp -n .env.example .env
```

## Environment variables

`.env.example` already contains working local development defaults, so you do not need to choose or create values.

| Variable             | Local default                                                   |
| -------------------- | --------------------------------------------------------------- |
| `WEB_DEV_PORT`       | `5173`                                                          |
| `WEB_PREVIEW_PORT`   | `4173`                                                          |
| `API_PORT`           | `8000`                                                          |
| `NUXT_API_ORIGIN`    | `http://localhost:8000`                                         |
| `BETTER_AUTH_URL`    | `http://localhost:5173`                                         |
| `BETTER_AUTH_SECRET` | `0sDgqXsAX6bE8HZhAZU2cgyxiZadAiDq`                              |
| `POSTGRES_USER`      | `medcore`                                                       |
| `POSTGRES_PASSWORD`  | `88b371bd09f9fe6e`                                              |
| `POSTGRES_DB`        | `medcore-db`                                                    |
| `POSTGRES_PORT`      | `5432`                                                          |
| `DATABASE_URL`       | `postgres://medcore:88b371bd09f9fe6e@127.0.0.1:5432/medcore-db` |
| `WEB_PORT`           | `3000`                                                          |

See [Environment variables](./environment.md) for what each variable does, how values are validated, and how the Docker stack uses them. Keep `DATABASE_URL` in sync with `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, and `POSTGRES_PORT`, and keep `NUXT_API_ORIGIN` in sync with `API_PORT`. Shell environment variables override `.env`.

These defaults are for local development only. Before running the Docker stack, change `POSTGRES_PASSWORD` and `BETTER_AUTH_SECRET`, and set `BETTER_AUTH_URL` and `WEB_PORT` as described in [Run with Docker](./docker.md).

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
