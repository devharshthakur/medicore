# System architecture

MedCore is a pnpm workspace orchestrated by Turborepo and Vite+. The repository contains a Nuxt web app, a Nitro API, a shared TypeScript package, a Drizzle/PostgreSQL package, and this VitePress documentation site.

## Request and data flow

```text
Browser
  │
  ▼
Nuxt web app ── /api/** proxy ──► Nitro API
                                     ├── Better Auth
                                     └── @medcore/db
                                           │
                                           ▼
                                      PostgreSQL
```

The browser sends `/api/**` requests to the web app. Nuxt forwards them to the API using `NUXT_API_ORIGIN`; the browser does not call the API origin directly. The API handles authentication and imports the shared database client from `@medcore/db`. In local development, PostgreSQL runs in Docker. In the Compose stack, services communicate over the Compose network.

## Workspace boundaries

| Path           | Responsibility                                                  |
| -------------- | --------------------------------------------------------------- |
| `apps/web/`    | Nuxt client, pages, authentication client, and API proxy        |
| `apps/api/`    | Nitro server, API routes, and Better Auth server configuration  |
| `apps/shared/` | Private shared-code package; no app imports it yet              |
| `packages/db/` | Drizzle schema, relations, PostgreSQL client, and migrations    |
| `scripts/`     | Root environment validation used by selected workspace commands |
| `docs/`        | VitePress project documentation                                 |

See the [workspace documentation](../workspace/web.md) for package details and commands.

## Development and deployment modes

- **Local development:** run Nuxt and Nitro on the host with hot reload; run PostgreSQL in Docker.
- **Docker Compose:** build and run the web app, API, and PostgreSQL as containers.
- **Documentation:** build and preview the VitePress site separately.

The setup guides explain these modes: [local development](../guide/setup.md) and [Docker](../guide/docker.md).

## Current status

The runtime and authentication scaffolding are wired together, but clinical and administrative workflows are not implemented. This architecture describes the current repository, not a production-ready hospital system. Use invented data only.
