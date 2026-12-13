# Database package: `@medcore/db`

`packages/db/` owns the Drizzle schema, relations, PostgreSQL client, and migration history. The API imports `db` and `schema` from this package.

The database client reads `DATABASE_URL` when the package loads. A valid connection URL must be available to commands and processes that import it.

## Local PostgreSQL

From the repository root:

```sh
cp -n .env.example .env
docker compose up -d db
vp run db migrate
```

Use `127.0.0.1` in the host `DATABASE_URL`; with Colima, `localhost` can resolve to an unreachable IPv6 address.

## Database commands

Run from the repository root:

| Command              | Purpose                                                        |
| -------------------- | -------------------------------------------------------------- |
| `vp run db generate` | Generate a SQL migration from schema changes                   |
| `vp run db migrate`  | Apply pending migrations                                       |
| `vp run db push`     | Push schema directly; use only with disposable local databases |
| `vp run db pull`     | Introspect the database into the schema                        |
| `vp run db studio`   | Start Drizzle Studio                                           |
| `vp run db check`    | Check migration history for conflicts                          |
| `vp run db up`       | Start PostgreSQL and Mailpit                                   |
| `vp run db start`    | Start the existing PostgreSQL and Mailpit containers           |
| `vp run db stop`     | Stop running containers without removing them                  |
| `vp run db down`     | Remove the PostgreSQL and Mailpit containers, keeping volumes  |
| `vp run db status`   | Show Compose services and check migration history              |
| `vp run db upgrade`  | Upgrade an older migrations folder format                      |

## Schema changes

1. Edit the schema in `src/schema/`.
2. Run `vp run db generate`.
3. Review the generated SQL in `drizzle/`.
4. Keep the migration and schema change together.

Do not edit `snapshot.json` by hand. Regenerate migrations instead. Do not use `db push` against data you need to keep.

## Demo data before 1.0

The project is still in progress, so the demo database is disposable. When a feature changes the schema:

1. Keep the generated Drizzle migration for the schema change.
2. Update the affected fixtures in `seed/` instead of writing a data migration or compatibility code for previously seeded rows.
3. Reset the database for a fresh demo state: `vp run db seed --reset <database-name>`.

Docker applies the migrations and seeds demo data only on the first boot of an empty database volume. A restart keeps its data. After a schema change, reset the database or start with a fresh volume to pick up the updated fixtures.

Once the project reaches 1.0, feature changes that affect stored data must include data migrations for existing data.

## Package README

The package-level `packages/db/README.md` is a short entry point for contributors browsing the source tree.
