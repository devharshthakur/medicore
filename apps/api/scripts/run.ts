import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

type Mode = 'dev' | 'preview' | 'start';

interface PackageManifest {
  bin?: string | Record<string, string>;
}

interface ServerCommand {
  executable: string;
  args: string[];
  extraEnv: Record<string, string>;
}

const DEFAULT_API_PORT = 8000;

const API_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT_ENV_FILE = join(API_ROOT, '..', '..', '.env');
const BUILT_ENTRY = join(API_ROOT, '.output', 'server', 'index.mjs');

function parseMode(value: string | undefined): Mode {
  if (value === 'dev' || value === 'preview' || value === 'start') {
    return value;
  }
  throw new Error(
    `Unknown mode "${value}". Expected "dev", "preview", or "start".`,
  );
}

function loadRootEnvFile(): void {
  if (existsSync(ROOT_ENV_FILE)) {
    process.loadEnvFile(ROOT_ENV_FILE);
  }
}

function readApiPort(): number {
  const raw = process.env.API_PORT ?? String(DEFAULT_API_PORT);
  const port = Number(raw);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      `API_PORT must be an integer between 1 and 65535; received "${raw}".`,
    );
  }

  return port;
}

function buildCommand(mode: Mode, port: number): ServerCommand {
  if (mode === 'start') {
    return buildStartCommand(port);
  }

  return {
    executable: process.execPath,
    args: [resolveNitroCli(), mode, '--port', String(port)],
    extraEnv: {},
  };
}

function buildStartCommand(port: number): ServerCommand {
  if (!existsSync(BUILT_ENTRY)) {
    console.error(
      `Built server not found at ${BUILT_ENTRY}. Run "pnpm --filter @medcore/api build" first.`,
    );
    process.exit(1);
  }

  return {
    executable: process.execPath,
    args: [BUILT_ENTRY],
    extraEnv: { PORT: String(port), NITRO_PORT: String(port) },
  };
}

function resolveNitroCli(): string {
  const require = createRequire(join(API_ROOT, 'package.json'));
  const packagePath = require.resolve('nitro/package.json');
  const manifest = require(packagePath) as PackageManifest;
  const bin =
    typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.nitro;

  if (bin === undefined) {
    throw new Error(`Could not resolve the Nitro CLI from ${packagePath}.`);
  }

  return join(dirname(packagePath), bin);
}

function runServer(command: ServerCommand): void {
  const child = spawn(command.executable, command.args, {
    cwd: API_ROOT,
    env: { ...process.env, ...command.extraEnv },
    stdio: 'inherit',
  });

  let shuttingDown = false;

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      shuttingDown = true;
      child.kill(signal);
    });
  }

  child.on('error', (error) => {
    console.error(error.message);
    process.exit(1);
  });

  child.on('exit', (code) => {
    if (shuttingDown && (code === null || code === 0)) {
      process.exit(0);
    }

    process.exit(code ?? 1);
  });
}

function main(): void {
  const mode = parseMode(process.argv[2]);
  loadRootEnvFile();
  const port = readApiPort();
  const command = buildCommand(mode, port);
  runServer(command);
}

main();
