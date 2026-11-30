# MedCore HMS

> [!IMPORTANT]
> Under active development. The repository is a scaffold; hospital workflows are not implemented. It is not ready for real patient care. Use invented data only.

MedCore HMS is an internship project exploring a multi-tenant hospital management platform for clinical and administrative workflows.

## Start here

The VitePress [documentation sources](docs/index.md) cover setup, Docker, architecture, apps, packages, scripts, and environment configuration.

| Guide                                                  | Description                                       |
| ------------------------------------------------------ | ------------------------------------------------- |
| [Local development setup](docs/guide/setup.md)         | Run the web app and API with PostgreSQL in Docker |
| [Run with Docker](docs/guide/docker.md)                | Build and run the complete stack                  |
| [System architecture](docs/architecture/overview.md)   | Understand service and package boundaries         |
| [Environment variables](docs/reference/environment.md) | Configure and validate the root `.env`            |

## Quick start

Prerequisites: Node.js `26.13.1`, Vite+ (provides `vp`), pnpm `12.22.0`, and Docker Compose.

```sh
vp install
cp -n .env.example .env
docker compose up -d db
vp run db:migrate
vp run dev
```

Open the web app at `http://localhost:5173`. For prerequisites, checks, troubleshooting, or the containerized setup, see the [full setup guide](docs/guide/setup.md).

## Workspace

| Path           | Purpose                     | Details                                                              |
| -------------- | --------------------------- | -------------------------------------------------------------------- |
| `apps/web/`    | Nuxt web app                | [Docs](docs/workspace/web.md) · [README](apps/web/README.md)         |
| `apps/api/`    | Nitro API                   | [Docs](docs/workspace/api.md) · [README](apps/api/README.md)         |
| `apps/shared/` | Shared TypeScript package   | [Docs](docs/workspace/shared.md) · [README](apps/shared/README.md)   |
| `packages/db/` | Drizzle and PostgreSQL      | [Docs](docs/workspace/database.md) · [README](packages/db/README.md) |
| `scripts/`     | Root environment validation | [Docs](docs/workspace/scripts.md) · [README](scripts/README.md)      |
| `docs/`        | VitePress documentation     | [Browse the source](docs/index.md)                                   |

## Technology

Nuxt 4, Vue, Nuxt UI, Tailwind CSS, Nitro 3, H3 v2, PostgreSQL, Drizzle ORM, Better Auth, TanStack Vue Query, Vite+, Turborepo, and pnpm.

## License

Released under the [MIT License](LICENSE).
