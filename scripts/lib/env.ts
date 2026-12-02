import { copyFileSync, existsSync } from 'node:fs';
import { z } from 'zod';
import { groups, type GroupName } from '../env/schema.ts';
import { ROOT_ENV_EXAMPLE_FILE, ROOT_ENV_FILE } from '../util/path.ts';
import { fail } from '../util/process.ts';

// Accept only known group names, and require at least one.
function parseGroups(args: string[]): GroupName[] {
  const known = Object.keys(groups);
  const unknown = args.filter((arg) => !known.includes(arg));

  if (args.length === 0 || unknown.length > 0) {
    const received = args.length === 0 ? 'none' : unknown.join(', ');
    fail(`Usage: vpx scripts/env/index.ts <group> [<group> ...]\nGroups: ${known.join(', ')}. Received: ${received}.`);
  }

  return args as GroupName[];
}

// Load the root .env into process.env. A missing file is not an error here: values
// can come from the shell, and validation reports whatever is missing.
// process.loadEnvFile never overwrites a variable that is already set.
function loadRootEnvFile(): void {
  if (existsSync(ROOT_ENV_FILE)) {
    process.loadEnvFile(ROOT_ENV_FILE);
  }
}

// Merge the selected groups into one schema and validate the process environment.
// A variable shared by two groups (for example DATABASE_URL) is checked once.
function validate(selected: GroupName[]): void {
  const shape = Object.assign({}, ...selected.map((name) => groups[name])) as z.ZodRawShape;
  const result = z.object(shape).safeParse(process.env);

  if (!result.success) {
    fail([`Invalid environment for: ${selected.join(', ')}`, '', z.prettifyError(result.error), '', `Fix the values in ${ROOT_ENV_FILE} (copy .env.example if it is missing). Nothing was started.`].join('\n'));
  }
}

// Create the CI .env from the documented example when the file is absent.
export function prepareCiEnvironment(): void {
  if (!process.env.CI || existsSync(ROOT_ENV_FILE)) return;

  if (!existsSync(ROOT_ENV_EXAMPLE_FILE)) {
    fail('Cannot create .env for CI: .env.example is missing.');
  }

  copyFileSync(ROOT_ENV_EXAMPLE_FILE, ROOT_ENV_FILE);
  console.log('Created .env from .env.example for CI.');
}

// Load and validate the root .env for the requested command groups.
export function validateEnvironment(args: string[]): void {
  const selected = parseGroups(args);
  loadRootEnvFile();
  validate(selected);
}
