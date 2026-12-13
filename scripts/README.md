# Scripts

Root tooling that is not a workspace package.

## Database commands

Run `vp run db --help` for the available commands. `vp run db up` starts PostgreSQL and Mailpit. `vp run db start` starts their existing containers, `vp run db stop` stops them without removing containers, and `vp run db down` removes their containers while preserving volumes. `vp run db status` shows the Compose `db` and `mail` services, then checks migration history. The `generate`, `migrate`, `push`, `pull`, `studio`, `check`, and `upgrade` commands call the corresponding `@medcore/db` scripts. Additional arguments are forwarded.

`vp run db seed --reset <database-name>` permanently erases the local demo database. See [seed/README.md](../seed/README.md) for safety rules.

## Environment validation

`scripts/env/schema.ts` defines the `web`, `api`, `db`, and `docker` groups. The root `dev`, `build`, `preview`, `docker:up`, and database commands validate their required groups before starting. `db up` uses `docker`; `db seed` uses `db` and `docker`; other database commands use `db`.

Shell values override the root `.env`. Package-qualified commands bypass root validation. Add or change variables in `schema.ts` and `.env.example` together.

## Checks

`vp run check` runs lint, typechecking, formatting checks, and the migration check. `vp run typecheck` includes the root scripts. CI uses the same check.
