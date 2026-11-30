# API: `@medcore/api`

The API is a Nitro 3 server built on H3 v2. It handles API routes, Better Auth, and database access through `@medcore/db`.

## Routes

Routes live in `server/api/`. File names map to URL paths; for example, `server/api/users/[id].get.ts` serves `GET /api/users/:id`.

| Route                | Purpose                      |
| -------------------- | ---------------------------- |
| `GET /api/hello`     | Sample route                 |
| `GET /api/db/health` | Checks database connectivity |
| `/api/auth/**`       | Better Auth handler          |

Nitro has no auto-imports. Import `defineHandler` from `nitro`, H3 helpers from `nitro/h3`, and local utilities explicitly.

## Commands

Run from the repository root:

| Command                           | Purpose                           |
| --------------------------------- | --------------------------------- |
| `vp run '@medcore/api#dev'`       | Start the API in development mode |
| `vp run '@medcore/api#build'`     | Build the server into `.output/`  |
| `vp run '@medcore/api#preview'`   | Build and run a local preview     |
| `vp run '@medcore/api#start'`     | Run the built server              |
| `vp run '@medcore/api#lint'`      | Lint the package                  |
| `vp run '@medcore/api#typecheck'` | Type-check with TypeScript        |

For the full local stack, run `vp run dev` from the repository root. See [local development setup](../guide/setup.md).

## Configuration

The API launcher reads `API_PORT` from the root `.env` (default `8000`). Authentication uses `BETTER_AUTH_URL` and `BETTER_AUTH_SECRET`; database access uses `DATABASE_URL`.

See [Environment variables](../reference/environment.md) for the values and validation rules.

## Package README

The package-level `apps/api/README.md` is a short entry point for contributors browsing the source tree.
