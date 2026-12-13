# Web app: `@medcore/web`

The Nuxt 4 app serves the browser interface. It uses Nuxt UI, Tailwind CSS, and TanStack Vue Query.

## Responsibilities

- Owns the client pages and app-level Vue plugins.
- Configures the Better Auth client in `app/utils/auth-client.ts`.
- Proxies `/api/**` requests to the API server through `server/api/[...path].ts`.

The proxy target is `NUXT_API_ORIGIN` from the root `.env`. The browser calls the web origin; Nuxt forwards each request to the configured API origin.

## Commands

Run from the repository root:

| Command                           | Purpose                           |
| --------------------------------- | --------------------------------- |
| `vp run '@medcore/web#dev'`       | Start the Nuxt development server |
| `vp run '@medcore/web#build'`     | Build the app                     |
| `vp run '@medcore/web#preview'`   | Build and serve a local preview   |
| `vp run '@medcore/web#lint'`      | Lint the package                  |
| `vp run '@medcore/web#typecheck'` | Type-check with Nuxt              |

For the full stack, use `vp run dev` instead. See [local development setup](../guide/setup.md).

## Configuration

| Variable           | Default                 | Purpose                            |
| ------------------ | ----------------------- | ---------------------------------- |
| `WEB_DEV_PORT`     | `5173`                  | Nuxt development server port       |
| `WEB_PREVIEW_PORT` | `4173`                  | Nuxt preview server port           |
| `NUXT_API_ORIGIN`  | `http://localhost:8000` | API target for the `/api/**` proxy |

See [Environment variables](../reference/environment.md) for validation and Docker behavior.

## Package README

The package-level `apps/web/README.md` is a short entry point for contributors browsing the source tree.
