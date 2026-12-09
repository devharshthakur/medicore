# @medcore/db

Shared Drizzle ORM schema, PostgreSQL client, relations, and migrations for MedCore HMS.

For local PostgreSQL, schema changes, and database commands, see the [database package documentation](../../apps/docs/workspace/database.md). The [environment reference](../../apps/docs/reference/environment.md) explains `DATABASE_URL` and related settings.

Quick local start from the repository root:

```sh
cp -n .env.example .env
docker compose up -d db
vp run db:migrate
```

Use `127.0.0.1`, not `localhost`, in the host `DATABASE_URL` when using Colima. Do not edit migration `snapshot.json` files by hand. Use `db:push` only with disposable local databases.
