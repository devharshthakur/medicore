# @medcore/seed

Resets the local Compose PostgreSQL to a repeatable MedCore demo state and seeds it with one verified fictional hospital and one verified demo patient. Clinical workflows are not implemented; the demo only makes the existing sign-up picker and dashboard usable.

```sh
vp run demo:seed --reset medcore-db
```

Replace `medcore-db` with the database name from `DATABASE_URL` in your `.env`. The confirmation exists so the command can never reset a database by accident: it refuses to run unless the name matches the configured target.

## What the command does

1. Validates the configuration from the repository's `.env` (nothing to add there).
2. Starts the local PostgreSQL service with `docker compose up -d db` and waits until it accepts queries.
3. Refuses anything that is not the configured loopback Compose database, and refuses to reset while other clients (web app, API, `psql`, drizzle studio) are connected to it.
4. Drops every schema in the target database and recreates an empty `public` schema, then reapplies the existing Drizzle migrations.
5. Creates the demo hospital and demo patient below.
6. Prints the demo credentials. It never prints connection credentials, and it never starts the web app or the API.

## Demo credentials

| Account          | Value                                                               |
| ---------------- | ------------------------------------------------------------------- |
| Hospital         | Meridian General Hospital (verified; appears in the sign-up picker) |
| Patient email    | `demo@medcore.local`                                                |
| Patient password | `MedCore-Demo-2026`                                                 |

These credentials are fixed, public, and owned by this package. They are safe only because the target is a disposable local demo database. Never reuse them anywhere real accounts exist.

## Data loss and recovery

**Every run permanently erases all data in the target database.** The reset drops every schema, including data created through the app. Back up anything you want to keep before running it:

```sh
docker compose exec -T db pg_dump -U medcore -d medcore-db > backup.sql
```

To restore later, pipe the same file back in with `psql` (and run `vp run db:migrate` first if the backup was taken on an empty database). If you seed by accident without a backup, the data is gone; the command leaves a fully migrated, working demo database behind, so development continues normally and you only lose your own records.

## Safety rules

The command refuses to run when:

- the `--reset` confirmation is missing or does not name the configured database;
- `DATABASE_URL` is not a loopback (`127.0.0.1` / `::1`) address;
- `DATABASE_URL` disagrees with the `POSTGRES_*` values in `.env`, so a stray URL cannot point at another server;
- the Compose `db` container does not exist or does not publish `127.0.0.1:<POSTGRES_PORT>`;
- another client is connected to the target database (it never disconnects them itself);
- any step fails mid-run; a failed run reports exactly what state the database is in instead of claiming success.

## Configuration

The seed adds no environment variables. The database and application settings come from the repository's existing `.env` (see `apps/docs/reference/environment.md`), and Docker must be running (`colima start` or Docker Desktop). The fixed demo credentials live in `seed/src/demo-data.ts`, not in `.env`.
