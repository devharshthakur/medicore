import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { fail } from './process.ts';

// Walking up from the working directory: a `new URL(..., import.meta.url)`
// base does not survive the TypeScript loader this package runs under.
function findRoot(start: string): string {
  let dir = resolve(start);

  for (;;) {
    if (existsSync(join(dir, 'pnpm-workspace.yaml'))) {
      return dir;
    }
    const parent = dirname(dir);
    if (parent === dir) {
      fail(`Could not find the repository root (pnpm-workspace.yaml) at or above ${start}. Run this command from the repository.`);
    }
    dir = parent;
  }
}

export const ROOT = findRoot(process.cwd());

export interface Target {
  database: string;
  user: string;
  password: string;
  host: string;
  port: string;
}

/**
 * Loads the root `.env`. Values already set in the shell win, matching every
 * other entrypoint in this repository.
 */
export function loadRootEnvFile(): void {
  const rootEnvFile = `${ROOT}/.env`;
  if (existsSync(rootEnvFile)) {
    process.loadEnvFile(rootEnvFile);
  }
}

export function resolveTarget(): Target {
  const urlError = 'DATABASE_URL must be a postgres:// or postgresql:// URL. Set it in the root .env (copy .env.example if it is missing). Nothing was changed.';

  const raw = process.env.DATABASE_URL;
  if (!raw) {
    fail(`DATABASE_URL is not set. ${urlError}`);
  }

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    fail(urlError);
  }

  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    fail(urlError);
  }

  const database = url.pathname.replace(/^\//, '');
  if (!database) {
    fail(`DATABASE_URL does not name a database. ${urlError}`);
  }

  const host = url.hostname;
  if (host !== '127.0.0.1' && host !== '::1') {
    fail(`Refusing to run: DATABASE_URL host ${host} is not a loopback address. This command only resets the local Compose database. Fix DATABASE_URL in .env. Nothing was changed.`);
  }

  const user = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);
  const port = url.port || '5432';

  const problems: string[] = [];
  if (!process.env.POSTGRES_DB) {
    problems.push('POSTGRES_DB is not set');
  } else if (database !== process.env.POSTGRES_DB) {
    problems.push(`the DATABASE_URL database "${database}" does not match POSTGRES_DB "${process.env.POSTGRES_DB}"`);
  }
  if (!process.env.POSTGRES_USER) {
    problems.push('POSTGRES_USER is not set');
  } else if (user !== process.env.POSTGRES_USER) {
    problems.push(`the DATABASE_URL user "${user}" does not match POSTGRES_USER "${process.env.POSTGRES_USER}"`);
  }
  if (!process.env.POSTGRES_PORT) {
    problems.push('POSTGRES_PORT is not set');
  } else if (port !== process.env.POSTGRES_PORT) {
    problems.push(`the DATABASE_URL port ${port} does not match POSTGRES_PORT ${process.env.POSTGRES_PORT}`);
  }
  if (!process.env.POSTGRES_PASSWORD) {
    problems.push('POSTGRES_PASSWORD is not set');
  } else if (password !== process.env.POSTGRES_PASSWORD) {
    problems.push('the DATABASE_URL password does not match POSTGRES_PASSWORD');
  }

  if (problems.length > 0) {
    fail(['Refusing to run: the configured database target does not match the local Compose settings.', ...problems.map((problem) => `- ${problem}`), 'Keep DATABASE_URL in sync with the POSTGRES_* values in the root .env. Nothing was changed.'].join('\n'));
  }

  return { database, user, password, host, port };
}
