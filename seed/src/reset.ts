import type postgres from 'postgres';

export async function countOtherClients(sql: postgres.Sql): Promise<number> {
  const [row] =
    await sql`select count(*)::int as count from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid() and backend_type = 'client backend'`;
  return row.count;
}

export async function resetSchema(sql: postgres.Sql): Promise<void> {
  await sql.begin(async (tx) => {
    await tx`set local lock_timeout = '10s'`;

    const [row] =
      await tx`select count(*)::int as count from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid() and backend_type = 'client backend'`;
    if (row.count > 0) {
      throw new Error(
        `Refusing to reset: ${row.count} other client connection(s) are connected to this database. Close them (web app, API, psql, drizzle studio) and run again. Nothing was changed.`,
      );
    }

    const schemas =
      await tx`select nspname from pg_namespace where nspname not in ('pg_catalog', 'information_schema') and nspname !~ '^pg_'`;
    for (const { nspname } of schemas) {
      await tx`drop schema ${tx.identifier(nspname)} cascade`;
    }
    await tx`create schema public`;
  });
}
