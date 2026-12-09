# Root scripts

The root `scripts/` directory contains tooling that is not a workspace package. Its current CLI validates environment variables before selected root commands run.

## Environment validation

Rules live in `scripts/env/schema.ts`. The CLI loads the root `.env` and validates only the groups required by each command:

| Commands                                                                                   | Groups       |
| ------------------------------------------------------------------------------------------ | ------------ |
| `vp run dev`, `vp run build`, `vp run preview`                                             | `api`, `web` |
| `vp run db:generate`, `db:migrate`, `db:push`, `db:pull`, `db:studio`, `db:check`           | `db`         |
| `vp run db:up`, `vp run docker:up`                                                          | `docker`     |

Shell values override `.env`. Package-qualified commands, such as `vp run '@medcore/web#dev'`, skip root validation. See [Environment variables](../reference/environment.md).

## Add or change a variable

1. Add or update its rule in the matching group in `scripts/env/schema.ts`.
2. Add or update the variable in `.env.example`.
3. Keep both files in sync.

Type-check the scripts with:

```sh
vp run typecheck:scripts
```

The existing `scripts/README.md` provides a source-tree entry point.

## Documentation site

The VitePress site is maintained in `apps/docs/`. Run these commands from the repository root:

| Command               | Purpose                                           |
| --------------------- | ------------------------------------------------- |
| `vp run docs:dev`     | Start the documentation dev server on port `5174` |
| `vp run docs:build`   | Build the static documentation site               |
| `vp run docs:preview` | Preview the built site                            |
