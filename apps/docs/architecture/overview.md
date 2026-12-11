# System architecture

MedCore is a pnpm workspace orchestrated by Turborepo and Vite+. The repository contains a Nuxt web app, a Nitro API, shared authentication and organization packages, a Drizzle/PostgreSQL package, and this VitePress documentation site.

## Request and data flow

```text
Browser
  │
  ▼
Nuxt web app ── /api/** proxy ──► Nitro API
                                      ├── Better Auth
                                      ├── @medcore/organization
                                      └── @medcore/db
                                           │
                                           ▼
                                      PostgreSQL
```

The browser sends `/api/**` requests to the web app. Nuxt forwards them to the API using `NUXT_API_ORIGIN`; the browser does not call the API origin directly. The API handles authentication, uses `@medcore/organization` for hospital and invitation workflows, and imports the shared database client from `@medcore/db`. In local development, PostgreSQL runs in Docker. In the Compose stack, services communicate over the Compose network.

## Workspace boundaries

| Path                      | Responsibility                                                                            |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| `apps/web/`               | Nuxt client, pages, authentication client, and API proxy                                  |
| `apps/api/`               | Nitro server, HTTP adapters, access-token checks, and Better Auth server configuration   |
| `apps/shared/`            | Shared domain constants, error codes, Zod schemas, and API DTO types                      |
| `packages/auth/`          | Better Auth setup, browser-facing mail delivery, and session/authentication capabilities |
| `packages/organization/`  | Custom Better Auth organization plugin and shared hospital/invitation workflows          |
| `packages/db/`            | Drizzle schema, relations, PostgreSQL client, and migrations                              |
| `scripts/`                | Root environment validation used by selected workspace commands                           |
| `apps/docs/`              | VitePress project documentation                                                           |

The organization package depends on `@medcore/db` and injected mail, password-hashing, and verification capabilities; it does not import `@medcore/auth`. Nitro routes retain HTTP validation, origin checks, access-token authentication, tenant scope checks, and request metadata.

See the [workspace documentation](../workspace/web.md) for package details and commands.

## Development and deployment modes

- **Local development:** run Nuxt and Nitro on the host with hot reload; run PostgreSQL in Docker.
- **Docker Compose:** build and run the web app, API, and PostgreSQL as containers.
- **Documentation:** build and preview the VitePress site separately.

The setup guides explain these modes: [local development](../guide/setup.md) and [Docker](../guide/docker.md).

## Current status

The runtime, authentication, onboarding, clinical directories, and core appointment workflow are implemented. Other clinical workflows remain incomplete. This architecture describes the current repository, not a production-ready hospital system. Use invented data only.
