import { spawnSync } from 'node:child_process';
import { validate } from './env/validate.ts';
import { ROOT } from './util/path.ts';
import { fail } from './util/process.ts';

const usage =
  'Usage: vp run db <up|start|stop|down|status|generate|migrate|push|pull|studio|check|upgrade|seed> [arguments]';
const lifecycle = ['up', 'start', 'stop', 'down'];
const commands = [
  'generate',
  'migrate',
  'push',
  'pull',
  'studio',
  'check',
  'upgrade',
];
const [command, ...args] = process.argv.slice(2);

function run(executable: string, childArgs: string[]): void {
  const result = spawnSync(executable, childArgs, {
    cwd: ROOT,
    stdio: 'inherit',
    env: process.env,
  });
  if (result.error)
    fail(`Could not run ${executable}: ${result.error.message}`);
  if (result.status !== 0)
    fail(
      `${executable} failed${result.signal ? ` with signal ${result.signal}` : ` with exit code ${result.status ?? 'unknown'}`}.`,
    );
}

if (command === '--help' || command === '-h') {
  console.log(usage);
} else {
  if (
    !command ||
    ![...commands, ...lifecycle, 'status', 'seed'].includes(command)
  ) {
    fail(usage);
  }
  if ((lifecycle.includes(command) || command === 'status') && args.length > 0)
    fail(usage);

  if (command === 'status') {
    validate(['db', 'docker']);
    run('docker', ['compose', '-f', 'compose.yaml', 'ps', 'db', 'mail']);
    run('vp', ['run', '@medcore/db#check']);
  } else if (lifecycle.includes(command)) {
    validate(['docker']);
    run('docker', [
      'compose',
      '-f',
      'compose.yaml',
      ...(command === 'up'
        ? ['up', '-d', 'db', 'mail']
        : [command, 'db', 'mail']),
    ]);
  } else {
    validate(command === 'seed' ? ['db', 'docker'] : ['db']);
    run('vp', [
      'run',
      command === 'seed' ? '@medcore/seed#seed' : `@medcore/db#${command}`,
      ...args,
    ]);
  }
}
