# Database package: `@medcore/db`

`packages/db/` owns the Drizzle schema, relations, PostgreSQL client, and migration history. The API imports `db` and `schema` from this package.

The database client reads `DATABASE_URL` when the package loads. A valid connection URL must be available to commands and processes that import it.

## Local PostgreSQL

From the repository root:

```sh
cp -n .env.example .env
docker compose up -d db
vp run db:migrate
```

Use `127.0.0.1` in the host `DATABASE_URL`; with Colima, `localhost` can resolve to an unreachable IPv6 address.

## Database commands

Run from the repository root:

| Command              | Purpose                                                        |
| -------------------- | -------------------------------------------------------------- |
| `vp run db:generate` | Generate a SQL migration from schema changes                   |
| `vp run db:migrate`  | Apply pending migrations                                       |
| `vp run db:push`     | Push schema directly; use only with disposable local databases |
| `vp run db:pull`     | Introspect the database into the schema                        |
| `vp run db:studio`   | Start Drizzle Studio                                           |
| `vp run db:check`    | Check migration history for conflicts                          |
| `vp run db:up`       | Start the local PostgreSQL container (only the `db` service)   |
| `vp run '@medcore/db#db:up'` | Upgrade an older migrations folder format               |

## Schema changes

1. Edit the schema in `src/schema/`.
2. Run `vp run db:generate`.
3. Review the generated SQL in `drizzle/`.
4. Keep the migration and schema change together.

Do not edit `snapshot.json` by hand. Regenerate migrations instead. Do not use `db:push` against data you need to keep.

## Package README

The package-level `packages/db/README.md` is a short entry point for contributors browsing the source tree.
