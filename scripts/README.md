# Scripts

Root tooling that is not a workspace package. The entrypoints stay small and use shared modules from `lib/` and `util/`.

## Entrypoints

| Script            | Command                            | Runs                                                                            |
| ----------------- | ---------------------------------- | ------------------------------------------------------------------------------- |
| `validate.ts`     | `vpx scripts/validate.ts`          | `vp run lint`, `typecheck`, `typecheck:scripts`, `format:check`, and `db:check` |
| `check.ts`        | `vpx scripts/check.ts`             | `vp run agent:validate`, then `vp run build`                                    |
| `format.ts`       | `vpx scripts/format.ts`            | `turbo run format`, then `prettier --write`                                     |
| `format-check.ts` | `vpx scripts/format-check.ts`      | `turbo run format:check`, then `prettier --check`                               |
| `env/index.ts`    | `vpx scripts/env/index.ts <group>` | Reads the root `.env`; no child commands                                        |
| `git/clean.ts`    | `vpx scripts/git/clean.ts`         | `git branch -D` and `git push --delete`                                         |

The root `agent:validate`, `ci:check`, `format`, `format:check`, and `git:clean` commands call these entrypoints.

`git/clean.ts` deletes branches locally and on every configured remote. `dev`, `main`, and every branch named as an argument are kept. Deleting a branch is destructive: commits that exist only on it are lost.

## Environment validation

`scripts/env/` checks the root `.env` against the rules in `schema.ts`. The root `dev`, `build`, `preview`, `docker:up`, and `db:*` scripts run it first and stop with an error if a value is invalid.

```sh
vpx scripts/env/index.ts <group> [<group> ...]
```

| Group    | Variables                                                                                                | Used by                   |
| -------- | -------------------------------------------------------------------------------------------------------- | ------------------------- |
| `web`    | `WEB_DEV_PORT`, `WEB_PREVIEW_PORT`, `NUXT_API_ORIGIN`                                                    | `dev`, `build`, `preview` |
| `api`    | `API_PORT`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `DATABASE_URL`                                      | `dev`, `build`, `preview` |
| `db`     | `DATABASE_URL`, `POSTGRES_USER`, `POSTGRES_DB`, `POSTGRES_PORT`                                          | `db:*`                    |
| `docker` | `WEB_PORT`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `POSTGRES_USER`, `POSTGRES_DB`, `POSTGRES_PASSWORD` | `docker:up`               |

Rules:

- Ports are whole numbers from 1 to 65535.
- URLs are `http` or `https`. `DATABASE_URL` is `postgres://` or `postgresql://`.
- `BETTER_AUTH_SECRET` is at least 32 characters.
- `POSTGRES_PASSWORD` is at least 16 characters.
- `POSTGRES_USER` and `POSTGRES_DB` are not empty.

Values already set in the shell override the file. Package-qualified commands such as `vp run '@medcore/web#dev'` skip validation.

## Adding a variable

1. Add the rule to the matching group in `scripts/env/schema.ts`.
2. Add the variable with a comment to `.env.example`.

Change both in the same commit.

## Type-check

```sh
vp run typecheck:scripts
```

## Project structure

```text
scripts/
├── lib/           # Domain logic shared by entrypoints
│   ├── commands.ts  # Root Vite+ command execution
│   ├── env.ts       # Environment loading, CI setup, and validation
│   ├── format.ts    # Turbo and Prettier execution
│   └── git.ts       # Branch cleanup
├── util/          # Low-level helpers
│   ├── path.ts      # Repository paths
│   └── process.ts   # Failure and child-process helpers
├── env/
│   ├── index.ts     # CLI: validates the selected environment groups
│   └── schema.ts    # Variable groups and validation rules
├── git/
│   └── clean.ts     # CLI: deletes unprotected branches
├── check.ts         # CLI: validation and production build for CI
├── format.ts        # CLI: format workspace and repository files
├── format-check.ts  # CLI: check formatting without changing files
├── validate.ts      # CLI: all required repository checks
├── README.md
└── tsconfig.json
```
