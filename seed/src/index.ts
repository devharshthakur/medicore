import { spawnSync } from 'node:child_process';

import postgres from 'postgres';

import { ensureComposeDatabase } from './compose.ts';
import { loadRootEnvFile, resolveTarget, ROOT } from './env.ts';
import { DEMO } from './demo-data.ts';
import { fail } from './process.ts';
import { countOtherClients, resetSchema } from './reset.ts';

const USAGE =
  'Usage: vp run demo:seed --reset <database-name>\n\n<database-name> must name the database in DATABASE_URL. Every run resets that database to the demo state.';

function parseArgs(argv: string[]): string {
  const [flag, name, ...rest] = argv;

  if (flag !== '--reset' || !name || name.startsWith('--') || rest.length > 0) {
    fail(
      `${argv.length === 0 ? 'This command resets its target database, so it refuses to run without an explicit confirmation.' : 'Unrecognized arguments.'}\n${USAGE}\nNothing was changed.`,
    );
  }

  return name;
}

async function waitForDatabase(
  sql: postgres.Sql,
  seconds: number,
): Promise<void> {
  const deadline = Date.now() + seconds * 1000;

  for (;;) {
    try {
      await sql`select 1`;
      return;
    } catch (error) {
      if (Date.now() > deadline) {
        fail(
          `The database did not become ready within ${seconds} seconds: ${error instanceof Error ? error.message : String(error)}. Nothing was seeded.`,
        );
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
}

async function main(): Promise<void> {
  const confirmation = parseArgs(process.argv.slice(2));
  loadRootEnvFile();
  const target = resolveTarget();

  if (confirmation !== target.database) {
    fail(
      `Refusing to run: --reset "${confirmation}" does not name the configured target database "${target.database}". ${USAGE}\nNothing was changed.`,
    );
  }

  console.log(
    `Target: ${target.user}@${target.host}:${target.port}/${target.database} (local Compose database)`,
  );
  console.log(
    'Warning: every run permanently erases all data in that database. Back up anything you want to keep.',
  );

  ensureComposeDatabase(target.port);

  const sql = postgres(process.env.DATABASE_URL as string, {
    max: 1,
    connect_timeout: 10,
  });
  await waitForDatabase(sql, 60);

  const [identity] =
    await sql`select current_database() as database, current_user as user`;
  if (identity.database !== target.database || identity.user !== target.user) {
    fail(
      `Refusing to run: the connection reached ${identity.user}@${identity.database}, not the configured ${target.user}@${target.database}. Nothing was changed.`,
    );
  }

  const otherClients = await countOtherClients(sql);
  if (otherClients > 0) {
    await sql.end({ timeout: 3 });
    fail(
      `Refusing to reset: ${otherClients} other client connection(s) are using ${target.database}. Close them (web app, API, psql, drizzle studio) and run again. Nothing was changed.`,
    );
  }

  try {
    await resetSchema(sql);
  } catch (error) {
    await sql.end({ timeout: 3 });
    fail(
      `Reset failed; the database was left unchanged. ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  console.log('Database reset. Applying migrations ...');

  const migration = spawnSync('vp', ['run', '@medcore/db#db:migrate'], {
    cwd: ROOT,
    stdio: 'inherit',
    env: process.env,
  });
  if (migration.error || migration.status !== 0) {
    await sql.end({ timeout: 3 });
    fail(
      migration.error
        ? `Could not run the migration command: ${migration.error.message}. The database is reset but not migrated. Run this command again.`
        : `Migrations failed with exit code ${migration.status}. The database is reset but not migrated and not seeded. Fix the error and run this command again.`,
    );
  }

  const tables =
    await sql`select table_name from information_schema.tables where table_schema = 'public'`;
  const names = new Set(tables.map((row) => row.table_name));
  for (const expected of [
    'organization',
    'hospital',
    'user',
    'account',
    'session',
    'verification',
    'member',
    'invitation',
    'system_setting',
    'address',
    'department',
    'doctor',
    'doctor_department',
    'doctor_availability',
    'patient',
  ]) {
    if (!names.has(expected)) {
      await sql.end({ timeout: 3 });
      fail(
        `Migrations did not create the "${expected}" table. The database is reset but not usable. Run this command again.`,
      );
    }
  }

  const { seedDemo } = await import('./demo.ts');
  await seedDemo();

  console.log('');
  console.log('Demo database ready.');
  console.log(
    `  Hospital: ${DEMO.hospital.name} (verified; appears in the sign-up picker)`,
  );
  console.log(`  Shared demo password: ${DEMO.password}`);
  console.log('  Accounts (all 9 roles):');
  for (const account of DEMO.accounts) {
    console.log(`    ${account.role.padEnd(16)} ${account.email}`);
  }
  console.log(
    `  Clinical master data: ${DEMO.departments.length} departments, 1 doctor profile (${DEMO.doctorProfile.availability.length} weekly windows), 1 patient profile (${DEMO.patientProfile.mrn})`,
  );
  console.log(
    'These credentials are public demo values, safe only for disposable local use. See seed/README.md.',
  );
  console.log(
    'This command did not start the app; run `vp run dev` to sign in.',
  );

  await sql.end({ timeout: 3 });
}

try {
  await main();
} catch (error) {
  fail(
    `Unexpected error: ${error instanceof Error ? error.message : String(error)}`,
  );
}
