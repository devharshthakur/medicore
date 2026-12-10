import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

type Mode = 'dev' | 'preview';

const MODES = {
  dev: { nuxtCommand: 'dev', portVariable: 'WEB_DEV_PORT', defaultPort: 5173 },
  preview: {
    nuxtCommand: 'preview',
    portVariable: 'WEB_PREVIEW_PORT',
    defaultPort: 4173,
  },
} as const satisfies Record<
  Mode,
  { nuxtCommand: string; portVariable: string; defaultPort: number }
>;

interface PackageManifest {
  bin?: string | Record<string, string>;
}

const WEB_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT_ENV_FILE = join(WEB_ROOT, '..', '..', '.env');

function parseMode(value: string | undefined): Mode {
  if (value === 'dev' || value === 'preview') {
    return value;
  }
  throw new Error(`Unknown mode "${value}". Expected "dev" or "preview".`);
}

function loadRootEnvFile(): void {
  if (existsSync(ROOT_ENV_FILE)) {
    process.loadEnvFile(ROOT_ENV_FILE);
  }
}

function readPort(mode: Mode): number {
  const { portVariable, defaultPort } = MODES[mode];
  const raw = process.env[portVariable] ?? String(defaultPort);
  const port = Number(raw);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      `${portVariable} must be an integer between 1 and 65535; received "${raw}".`,
    );
  }

  return port;
}

function resolveNuxtCli(): string {
  const require = createRequire(join(WEB_ROOT, 'package.json'));
  const packagePath = require.resolve('nuxt/package.json');
  const manifest = require(packagePath) as PackageManifest;
  const bin =
    typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.nuxt;

  if (bin === undefined) {
    throw new Error(`Could not resolve the Nuxt CLI from ${packagePath}.`);
  }

  return join(dirname(packagePath), bin);
}

function runNuxt(nuxtCli: string, nuxtCommand: string, port: number): void {
  const child = spawn(
    process.execPath,
    [nuxtCli, nuxtCommand, '--port', String(port), '--strictPort'],
    {
      cwd: WEB_ROOT,
      env: process.env,
      stdio: 'inherit',
    },
  );

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => child.kill(signal));
  }

  child.on('error', (error) => {
    console.error(error.message);
    process.exit(1);
  });

  child.on('exit', (code) => {
    process.exit(code ?? 1);
  });
}

function main(): void {
  const mode = parseMode(process.argv[2]);
  loadRootEnvFile();
  const port = readPort(mode);
  const nuxtCli = resolveNuxtCli();
  runNuxt(nuxtCli, MODES[mode].nuxtCommand, port);
}

main();
