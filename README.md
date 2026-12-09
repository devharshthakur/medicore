# MedCore HMS

> [!IMPORTANT]
> Under active development. The repository is a scaffold; hospital workflows are not implemented. It is not ready for real patient care. Use invented data only.

MedCore HMS is an internship project exploring a multi-tenant hospital management platform for clinical and administrative workflows.

## Start here

Read the documentation at **[devharshthakur.github.io/medicore](https://devharshthakur.github.io/medicore/)**. It covers setup, Docker, architecture, apps, packages, scripts, and environment configuration.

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

For a ready-made demo login instead of signing up, run `vp run demo:seed --reset <database-name>` (it erases the target database on every run) and see [seed/README.md](seed/README.md) for the fixed credentials and warnings.

Prerequisites: Node.js `26.13.1`, Vite+ (provides `vp`), pnpm `12.22.0`, and Docker Compose.

```text
medicore/
├── apps/
│   ├── web/                     # Client: Nuxt web app that runs in the browser
│   │   ├── app/
│   │   │   ├── assets/css/      # Global styles and the Tailwind entry
│   │   │   ├── pages/           # File-based routes
│   │   │   ├── plugins/         # TanStack Vue Query SSR setup
│   │   │   └── utils/           # Better Auth browser client
│   │   ├── server/api/          # Proxy that forwards /api/** to the Nitro API
│   │   └── nuxt.config.ts       # Nuxt, Nuxt UI, and module configuration
│   ├── api/                     # Backend: Nitro API server
│   │   ├── server/api/          # HTTP routes for auth, database health, and hello
│   │   ├── server/utils/        # Better Auth server configuration
│   │   └── nitro.config.ts      # Nitro server configuration
│   ├── shared/                  # Shared constants, error codes, Zod schemas, and API DTOs
│   └── docs/                    # VitePress documentation site
│       ├── guide/               # Setup and Docker guides
│       ├── workspace/           # Per-app and per-package pages
│       ├── architecture/        # Architecture overview
│       └── reference/           # Environment reference
├── packages/
│   ├── auth/                    # Better Auth server, client, and local mail delivery
│   ├── organization/            # Better Auth plugin and shared hospital/invitation workflows
│   └── db/                      # Database: Drizzle schema, relations, and client
│       ├── drizzle/             # Generated SQL migrations and snapshots
│       └── src/                 # Table schemas and relations
├── tooling/                     # Shared ESLint, Prettier, and TypeScript config packages
├── seed/                        # Demo database reset and seed (local only)
├── scripts/                     # Root tooling
│   ├── env/                     # Environment validation CLI
│   ├── git/                     # Git maintenance helper
│   └── format.ts                # Repository formatter
├── compose.yaml                 # PostgreSQL and the containerized app stack
├── Dockerfile                   # Container targets for the web app, API, and migrations
├── turbo.json                   # Turborepo task pipeline
├── vite.config.ts               # Vite+ workspace config and staged hooks
└── pnpm-workspace.yaml          # pnpm workspace and dependency policy
```

Per-workspace pages on the docs site: [web](https://devharshthakur.github.io/medicore/workspace/web), [API](https://devharshthakur.github.io/medicore/workspace/api), [organization package](https://devharshthakur.github.io/medicore/workspace/organization), [shared package](https://devharshthakur.github.io/medicore/workspace/shared), [database](https://devharshthakur.github.io/medicore/workspace/database), and [scripts](https://devharshthakur.github.io/medicore/workspace/scripts).

## Technology

| Part           | Built with                               |
| -------------- | ---------------------------------------- |
| Language       | TypeScript                               |
| Client         | Nuxt 4, Vue 3, Nuxt UI 4, Tailwind CSS 4 |
| Backend        | Nitro 3, H3 v2                           |
| Database       | PostgreSQL 17                            |
| ORM            | Drizzle ORM, Drizzle Kit                 |
| Authentication | Better Auth                              |
| Client state   | TanStack Vue Query                       |
| Repository     | pnpm workspaces, Turborepo               |
| Toolchain      | Vite+, ESLint, Prettier                  |
| Documentation  | VitePress                                |

## License

Released under the [MIT License](LICENSE).
