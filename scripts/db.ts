import { spawnSync } from 'node:child_process';
import { validate } from './env/validate.ts';
import { ROOT } from './util/path.ts';
import { fail } from './util/process.ts';

const usage =
  'Usage: vp run db <up|generate|migrate|push|pull|studio|check|upgrade|seed> [arguments]';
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

if (command === '--help' || command === '-h') {
  console.log(usage);
} else {
  if (!command || ![...commands, 'up', 'seed'].includes(command)) {
    fail(usage);
  }
  if (command === 'up' && args.length > 0) fail(usage);

  validate(
    command === 'seed'
      ? ['db', 'docker']
      : command === 'up'
        ? ['docker']
        : ['db'],
  );
  const executable = command === 'up' ? 'docker' : 'vp';
  const childArgs =
    command === 'up'
      ? ['compose', '-f', 'compose.yaml', 'up', '-d', 'db', 'mail']
      : [
          'run',
          command === 'seed' ? '@medcore/seed#seed' : `@medcore/db#${command}`,
          ...args,
        ];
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
