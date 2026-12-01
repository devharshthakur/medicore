import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const checks = ['lint', 'typecheck', 'typecheck:scripts', 'format:check', 'db:check'];
let failed = false;

for (const check of checks) {
  const result = spawnSync('vp', ['run', check], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, CI: '1', NO_COLOR: '1' },
  });

  if (result.status === 0 && !result.error) {
    console.log(`PASS ${check}`);
    continue;
  }

  failed = true;
  console.error(`FAIL ${check}`);
  if (result.stdout) process.stderr.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) console.error(result.error.message);
  if (result.signal) console.error(`Terminated by signal: ${result.signal}`);
}

console.log(failed ? 'Validation failed.' : 'Validation passed.');
process.exitCode = failed ? 1 : 0;
