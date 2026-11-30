# MedCore HMS

> [!IMPORTANT]
> Under active development. The repository is a scaffold; hospital workflows are not implemented. It is not ready for real patient care. Use invented data only.

MedCore HMS is an internship project exploring a multi-tenant hospital management platform for clinical and administrative workflows.

## Start here

Read the documentation at **[devharshthakur.github.io/medicore](https://devharshthakur.github.io/medicore/)**. It covers setup, Docker, architecture, apps, packages, scripts, and environment configuration.

| Guide                                                                                    | Description                                       |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------- |
| [Local development setup](https://devharshthakur.github.io/medicore/guide/setup)         | Run the web app and API with PostgreSQL in Docker |
| [Run with Docker](https://devharshthakur.github.io/medicore/guide/docker)                | Build and run the complete stack                  |
| [System architecture](https://devharshthakur.github.io/medicore/architecture/overview)   | Understand service and package boundaries         |
| [Environment variables](https://devharshthakur.github.io/medicore/reference/environment) | Configure and validate the root `.env`            |

## Quick start

Prerequisites: Node.js `26.13.1`, Vite+ (provides `vp`), pnpm `12.22.0`, and Docker Compose.

```sh
vp install
cp -n .env.example .env
docker compose up -d db
vp run db:migrate
vp run dev
```

Open the web app at `http://localhost:5173`. For prerequisites, checks, troubleshooting, or the containerized setup, see the [full setup guide](https://devharshthakur.github.io/medicore/guide/setup).

## Workspace

| Path           | Purpose                     | Documentation                                                                    |
| -------------- | --------------------------- | -------------------------------------------------------------------------------- |
| `apps/web/`    | Nuxt web app                | [Web app](https://devharshthakur.github.io/medicore/workspace/web)               |
| `apps/api/`    | Nitro API                   | [API](https://devharshthakur.github.io/medicore/workspace/api)                   |
| `apps/shared/` | Shared TypeScript package   | [Shared package](https://devharshthakur.github.io/medicore/workspace/shared)     |
| `packages/db/` | Drizzle and PostgreSQL      | [Database package](https://devharshthakur.github.io/medicore/workspace/database) |
| `scripts/`     | Root environment validation | [Root scripts](https://devharshthakur.github.io/medicore/workspace/scripts)      |
| `docs/`        | VitePress documentation     | [Browse the docs](https://devharshthakur.github.io/medicore/)                    |

## Technology

Nuxt 4, Vue, Nuxt UI, Tailwind CSS, Nitro 3, H3 v2, PostgreSQL, Drizzle ORM, Better Auth, TanStack Vue Query, Vite+, Turborepo, and pnpm.

## Documentation references

Repository README files:

- [Web app README](apps/web/README.md)
- [API README](apps/api/README.md)
- [Shared package README](apps/shared/README.md)
- [Database package README](packages/db/README.md)
- [Root scripts README](scripts/README.md)

## License

Released under the [MIT License](LICENSE).
