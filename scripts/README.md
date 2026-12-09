# Scripts

Root tooling that is not a workspace package. Each entrypoint holds its own command logic and uses `util/` only for shared repository paths and failure output.

## Entrypoints

| Script         | Command                             | Runs                                                                         |
| -------------- | ----------------------------------- | ---------------------------------------------------------------------------- |
| `format.ts`    | `vpx scripts/format.ts [check]`     | `turbo run format`, then `prettier --write`; with `check`, the check variants |
| `env/index.ts` | `vpx scripts/env/index.ts <group>`  | Reads the root `.env`; no child commands                                     |
| `git/clean.ts` | `vpx scripts/git/clean.ts [branch]` | `git branch -D` and `git push --delete`                                      |

The root `agent:validate` and `check:ci` commands are direct `vp run` chains in `package.json`. CI runs `check:ci` on every push and pull request, and runs `vp run build` as a separate job only for `main`. `format`, `format:check`, and `git:clean` call the entrypoints above.

`git/clean.ts` deletes branches locally and on every configured remote. `dev`, `main`, every branch named as an argument, and every branch checked out in a worktree are kept. Deleting a branch is destructive: commits that exist only on it are lost.

## Formatting

`scripts/format.ts` formats the workspace packages and the root configuration files. Pass `check` to verify without changing files.

```sh
vpx scripts/format.ts
vpx scripts/format.ts check
```

The root `format` and `format:check` commands wrap these two modes.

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
├── util/            # Shared helpers
│   ├── path.ts      # Repository paths
│   └── process.ts   # Failure output
├── env/
│   ├── index.ts     # CLI: validates the selected environment groups
│   └── schema.ts    # Variable groups and validation rules
├── git/
│   └── clean.ts     # CLI: deletes unprotected branches
├── format.ts        # CLI: formats or checks workspace and root files
├── README.md
└── tsconfig.json
```
