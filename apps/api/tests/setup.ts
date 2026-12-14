import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Load the repository root .env (same file the dev launcher uses) so the
// Drizzle client gets DATABASE_URL before any service module is imported.
const here = dirname(fileURLToPath(import.meta.url));
const envPath = resolve(here, '../../../.env');

try {
  const content = readFileSync(envPath, 'utf8');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    process.env[key] ??= value;
  }
} catch {
  // CI provides env vars directly.
}
