import { spawnSync } from 'node:child_process';

import { ROOT } from './env.ts';
import { fail } from './process.ts';

export interface ComposeDb {
  containerId: string;
}

function run(
  command: string,
  args: string[],
): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(command, args, { cwd: ROOT, encoding: 'utf8' });
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

function compose(args: string[]): {
  status: number | null;
  stdout: string;
  stderr: string;
} {
  return run('docker', ['compose', '-f', `${ROOT}/compose.yaml`, ...args]);
}

function isDaemonDown(stderr: string): boolean {
  return /docker daemon|Is the docker daemon|cannot connect to the docker api|docker\.sock/i.test(
    stderr,
  );
}

export function ensureComposeDatabase(port: string): ComposeDb {
  const quiet = compose(['ps', '-aq', 'db']);

  if (quiet.status !== 0) {
    if (isDaemonDown(quiet.stderr)) {
      fail(
        'Docker is not running. Start it (for example `colima start` or Docker Desktop) and run this command again. Nothing was changed.',
      );
    }
    fail(
      `Could not inspect the Compose database service:\n${quiet.stderr.trim()}`,
    );
  }

  let containerId = quiet.stdout.trim().split('\n')[0];

  if (containerId) {
    if (!inspectRunning(containerId)) {
      startDbService();

      containerId = composeIdAfterStart();
    }
  } else {
    startDbService();
    containerId = composeIdAfterStart();
  }

  const info = inspect(containerId);
  if (!info.running) {
    fail(
      'The Compose db container is not running. Run `docker compose up -d db` and try again. Nothing was changed.',
    );
  }
  if (typeof info.image === 'string' && !info.image.startsWith('postgres:')) {
    fail(
      `Refusing to run: the Compose db container runs image ${info.image}, not postgres. Check compose.yaml. Nothing was changed.`,
    );
  }
  const binding = info.portBinding;
  if (!binding || binding.HostIp !== '127.0.0.1' || binding.HostPort !== port) {
    fail(
      `Refusing to run: the Compose db container does not publish 127.0.0.1:${port}. DATABASE_URL does not point at the local Compose database. Nothing was changed.`,
    );
  }

  return { containerId };
}

function startDbService(): void {
  console.log(
    'Starting the local PostgreSQL service (docker compose up -d db) ...',
  );
  const up = compose(['up', '-d', 'db']);
  if (up.status !== 0) {
    if (isDaemonDown(up.stderr)) {
      fail(
        'Docker is not running. Start it (for example `colima start` or Docker Desktop) and run this command again. Nothing was changed.',
      );
    }
    fail(`docker compose up -d db failed:\n${up.stderr.trim()}`);
  }
}

function composeIdAfterStart(): string {
  const containerId = compose(['ps', '-q', 'db']).stdout.trim().split('\n')[0];
  if (!containerId) {
    fail(
      'The Compose db service did not start. Run `docker compose up -d db` by hand and check its output. Nothing was changed.',
    );
  }
  return containerId;
}

interface ContainerInfo {
  running: boolean;
  image: string | undefined;
  portBinding: { HostIp: string; HostPort: string } | undefined;
}

function inspect(containerId: string): ContainerInfo {
  const result = run('docker', ['inspect', containerId]);
  if (result.status !== 0) {
    fail(
      `Could not inspect the Compose db container:\n${result.stderr.trim()}`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(result.stdout)[0];
  } catch {
    fail(
      'Could not read `docker inspect` output for the Compose db container.',
    );
  }

  const info = parsed as {
    State?: { Running?: boolean };
    Config?: { Image?: string };
    HostConfig?: {
      PortBindings?: Record<
        string,
        Array<{ HostIp: string; HostPort: string }>
      >;
    };
  };

  return {
    running: info.State?.Running === true,
    image: info.Config?.Image,
    portBinding: info.HostConfig?.PortBindings?.['5432/tcp']?.[0],
  };
}

function inspectRunning(containerId: string): boolean {
  return inspect(containerId).running;
}
