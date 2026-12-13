# Root scripts

Run `vp run check` for linting, typechecking, formatting checks, and migration checks. CI runs the same command.

## Database and environment

Run `vp run db --help` to list database commands. `vp run db up` starts PostgreSQL and Mailpit. `vp run db seed --reset <database-name>` permanently erases the local demo database. See [the database guide](./database.md) and `seed/README.md` for safety rules.

Rules live in `scripts/env/schema.ts`. Root commands validate these groups:

| Commands | Groups |
| --- | --- |
| `vp run dev`, `vp run build`, `vp run preview` | `api`, `web` |
| `vp run db generate`, `migrate`, `push`, `pull`, `studio`, `check`, `upgrade` | `db` |
| `vp run db up`, `start`, `stop`, `down`, `vp run docker:up` | `docker` |
| `vp run db seed`, `vp run db status` | `db`, `docker` |

Shell values override `.env`. Package-qualified commands bypass root validation. See [Environment variables](../reference/environment.md).

## Documentation site

Use `vp run '@medcore/docs#dev'`, `vp run '@medcore/docs#build'`, and `vp run '@medcore/docs#preview'`. Root `build` includes the docs; root `dev` and `preview` do not.
