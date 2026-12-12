import { spawnSync } from 'node:child_process';

import postgres from 'postgres';

import { ensureComposeDatabase } from './compose.ts';
import { loadRootEnvFile, resolveTarget, ROOT } from './env.ts';
import { DEMO } from './demo-data.ts';
import { fail } from './process.ts';
import { countOtherClients, resetSchema } from './reset.ts';

type Mode = { kind: 'reset'; database: string } | { kind: 'bootstrap' };

const USAGE = [
  'Usage:',
  '  vp run demo:seed --reset <database-name>  reset the local Compose database to the demo state',
  '  vp run demo:seed --bootstrap              seed an empty migrated database and keep existing data',
].join('\n');

function parseArgs(argv: string[]): Mode {
  if (argv.length === 1 && argv[0] === '--bootstrap') {
    return { kind: 'bootstrap' };
  }

  const [flag, name, ...rest] = argv;

  if (flag !== '--reset' || !name || name.startsWith('--') || rest.length > 0) {
    fail(
      `${argv.length === 0 ? 'This command changes a database, so it refuses to run without an explicit mode.' : 'Unrecognized arguments.'}\n${USAGE}\nNothing was changed.`,
    );
  }

  return { kind: 'reset', database: name };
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

async function bootstrap(): Promise<void> {
  const url = process.env.DATABASE_URL;

  if (!url) {
    fail(
      'DATABASE_URL is not set. Set it in the root .env (copy .env.example if it is missing). Nothing was changed.',
    );
  }

  const sql = postgres(url, { max: 1, connect_timeout: 10 });
  await waitForDatabase(sql, 60);

  let marker: string | undefined;
  let userCount = 0;
  try {
    const [setting] =
      await sql`select value from system_setting where key = 'demo_seed'`;
    marker = setting?.value;

    if (!marker) {
      const [users] = await sql`select count(*)::int as count from "user"`;
      userCount = users.count;
    }
  } catch (error) {
    await sql.end({ timeout: 3 });
    fail(
      `Refusing to seed: the database schema is not initialized (${error instanceof Error ? error.message : String(error)}). Apply the migrations first. Nothing was changed.`,
    );
  }

  if (marker) {
    console.log(
      'Demo data is already present. Leaving the database unchanged.',
    );
    await sql.end({ timeout: 3 });
    return;
  }

  if (userCount > 0) {
    await sql.end({ timeout: 3 });
    fail(
      'Refusing to seed: the database contains data that is not in the demo state. Back it up and reset it explicitly with `vp run demo:seed --reset <database-name>`. Nothing was changed.',
    );
  }

  console.log('Empty database detected. Seeding demo data ...');

  const { seedDemo } = await import('./demo.ts');
  await seedDemo();
  printSummary();

  await sql.end({ timeout: 3 });
}

function printSummary(): void {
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
    `  Clinical master data: ${DEMO.departments.length} departments, 1 doctor profile (${DEMO.doctorProfile.availability.length} weekly windows), 1 patient profile (${DEMO.patientProfile.mrn}), ${DEMO.appointments.length} appointments`,
  );
  console.log(
    'These credentials are public demo values, safe only for disposable local use. See seed/README.md.',
  );
}

async function main(): Promise<void> {
  const mode = parseArgs(process.argv.slice(2));
  loadRootEnvFile();

  if (mode.kind === 'bootstrap') {
    await bootstrap();
    return;
  }

  const target = resolveTarget();

  if (mode.database !== target.database) {
    fail(
      `Refusing to run: --reset "${mode.database}" does not name the configured target database "${target.database}". ${USAGE}\nNothing was changed.`,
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
    'appointment',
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
  printSummary();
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
