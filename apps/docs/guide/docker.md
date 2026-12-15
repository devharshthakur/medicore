# Run with Docker

Use Docker Compose to build and run the web app, API, and PostgreSQL together. You do not need to install the app's dependencies on your machine. For development with hot reload, see [Local development setup](./setup.md).

MedCore is still under development and its hospital workflows are not implemented. Use only invented data. The stack is not ready for real patient care or production use.

The web app is bound to `127.0.0.1` and uses unencrypted HTTP. Do not expose it to the internet or untrusted networks. Public deployment would need HTTPS and additional security, privacy, backup, and compliance measures.

## Before you start

You need Docker running with Compose and the Buildx plugin. Check them with:

```sh
docker info
docker buildx version
```

You also need `openssl` to generate secrets, and enough disk space for the images and PostgreSQL volume. Run the following commands from the repository root.

## Configure

Create an environment file without overwriting an existing one:

```sh
cp -n .env.example .env
```

Open `.env` and set these values:

| Variable             | What to use                                                                |
| -------------------- | -------------------------------------------------------------------------- |
| `POSTGRES_USER`      | Database user; the example uses `medcore`.                                 |
| `POSTGRES_DB`        | Database name; the example uses `medcore-db`.                              |
| `POSTGRES_PASSWORD`  | Generate with `openssl rand -hex 32`. It must be at least 16 characters.   |
| `BETTER_AUTH_SECRET` | Generate with `openssl rand -hex 32`. It must be at least 32 characters.   |
| `EMR_ENCRYPTION_KEY` | Generate with `openssl rand -base64 32`. It must decode to 32 bytes.       |
| `BETTER_AUTH_URL`    | The address you open in your browser, normally `http://localhost:3000`.    |
| `WEB_PORT`           | `3000`, or another free port. It must match the port in `BETTER_AUTH_URL`. |

If you also use local development, update the password in `DATABASE_URL` to match `POSTGRES_PASSWORD`. Keep `.env` private, back it up securely, and do not commit it. Keep `BETTER_AUTH_SECRET` stable: changing it invalidates existing sessions. Keep `EMR_ENCRYPTION_KEY` stable too: changing it makes existing medical record notes unreadable. See [Environment variables](../reference/environment.md) for all variable behavior.

> [!CAUTION]
> PostgreSQL uses `POSTGRES_USER`, `POSTGRES_DB`, and `POSTGRES_PASSWORD` when it first creates the `postgres-data` volume. Changing them later does not change the existing database. Do not delete the volume to fix a mismatch; it contains your data.

Local development and Docker share the same `.env` and PostgreSQL volume. When switching between them, set `BETTER_AUTH_URL` to the address for the mode you are using: normally `http://localhost:5173` for local development and `http://localhost:3000` for Docker. If you change `WEB_PORT`, update the Docker URL to match.

## Start the app

```sh
DOCKER_BUILDKIT=1 docker compose -f compose.yaml up --build -d
```

The first build can take several minutes. Compose starts PostgreSQL, waits for it to become healthy, applies migrations, seeds the demo data on a fresh database, and then starts the API and web app. Open `http://localhost:3000`, or the address configured in `BETTER_AUTH_URL`.

Seeding runs only on the first boot of an empty database volume. Restarts keep their data. After a schema change, the existing volume is not re-seeded: reset the database explicitly or start with a fresh volume to get the updated demo fixtures. See [Demo data before 1.0](../workspace/database.md#demo-data-before-10).

If you already have Vite+ installed, you can use `vp run docker:up` instead. It validates the Docker environment values and checks Buildx before starting Compose. The direct Compose command does not run that validation.

To inspect the containers and logs:

```sh
docker compose -f compose.yaml ps -a
docker compose -f compose.yaml logs --tail=100
```

## Stop the app

Stop the containers and keep the database:

```sh
docker compose -f compose.yaml down
```

> [!CAUTION]
> `vp run docker:down` preserves the `postgres-data` volume. Passing `--volumes` deletes it and all its data. Back up first.

## Updates and backups

Back up the database and `.env` before updating. Test restores on a separate installation.

After updating the source, run the start command again to rebuild the images and apply pending migrations. A migration can change the database schema; rolling back an image alone does not roll back the database. Demo fixtures are not updated on an existing volume; reset the database if you need the new demo data.

### Back up the database

With the stack running:

```sh
docker compose -f compose.yaml exec -T db \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > medcore-backup.dump
```

Check that the command succeeded and the dump is not empty. A dump can contain sensitive data: encrypt it, restrict access, and keep a copy off the host.

### Restore a backup

Restore into a separate, empty PostgreSQL database with `pg_restore` and a compatible PostgreSQL version. Verify the restored data before replacing an installation. Restoring over live data can destroy it.

## Troubleshooting

| Problem                | What to check                                                                                |
| ---------------------- | -------------------------------------------------------------------------------------------- |
| Compose cannot connect | Start Docker and run `docker info`.                                                          |
| A variable is missing  | Add it to `.env` and run the start command again.                                            |
| Port 3000 is in use    | Choose another `WEB_PORT` and update `BETTER_AUTH_URL` to match.                             |
| Startup fails          | Check the logs. A failed migration or seed stops the API; do not delete the database to bypass it. |
| Demo data is stale     | Reset the database or use a fresh volume; seeding never overwrites existing data.            |
| Users are signed out   | Check that `BETTER_AUTH_SECRET` has not changed. A new secret invalidates existing sessions. |

The stack also runs an S3-compatible object store (`storage` service, MinIO) used for medical attachments, lab report files, and doctor signatures. It listens on `127.0.0.1:${OBJECT_STORAGE_PORT:-9000}` with its console on port 9001, and the API creates the bucket on first upload.

For local HTTPS, start the optional Caddy proxy profile:

```sh
docker compose --profile proxy up -d proxy
```

Caddy serves `https://localhost` (with its internal CA) in front of the web app and adds security headers. Set `DOMAIN` and `BETTER_AUTH_URL` to the public HTTPS origin in production.
