# API: `@medcore/api`

The API is a Nitro 3 server built on H3 v2. It handles HTTP routes, Better Auth integration, and database access through `@medcore/db`.

Hospital and invitation routes adapt HTTP requests to the shared `@medcore/organization` services. The API keeps request validation, trusted-origin checks, access-token authentication, tenant-scope checks, response contracts, and request audit metadata at the HTTP boundary.

## Routes

Routes live in `server/api/`. File names map to URL paths; for example, `server/api/users/[id].get.ts` serves `GET /api/users/:id`.

| Route                | Purpose                      |
| -------------------- | ---------------------------- |
| `GET /api/hello`     | Sample route                 |
| `GET /api/db/health` | Checks database connectivity |
| `/api/auth/**`       | Better Auth handler and MedCore session routes |
| `/api/hospitals/:id/departments/**` | Hospital clinical department management |
| `/api/doctors/**`    | Doctor profiles, candidates, and repeating weekly availability |
| `/api/patients/**`   | Patient profiles, candidates, and patient self-service (`/api/patients/me`) |

Nitro has no auto-imports. Import `defineHandler` from `nitro`, H3 helpers from `nitro/h3`, and local utilities explicitly.

### Session management

These routes require a valid MedCore access cookie or bearer token and a verified email. Mutating requests also use the existing trusted-origin check.

- `GET /api/auth/sessions` lists the caller's active sessions. Each entry contains an opaque `id`, creation and expiry times, IP address, user agent, and `current` flag. It never contains session or refresh tokens.
- `DELETE /api/auth/sessions/:id` revokes one of the caller's sessions. Unknown IDs and IDs owned by another user return 404.
- `DELETE /api/auth/sessions` revokes all of the caller's sessions, including the current session.

Both delete routes return `{ "ok": true }`. Deleting the current session clears the MedCore access and refresh cookies. The Better Auth session cookie can remain in the browser, but its deleted session is no longer valid. Deleting a session cascades to its refresh family and refresh tokens; access tokens are checked against the session on every authenticated request.

The Better Auth `GET /api/auth/list-sessions` endpoint is disabled because its response can expose session tokens. Use the MedCore list instead. Existing Better Auth revocation routes remain available.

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
