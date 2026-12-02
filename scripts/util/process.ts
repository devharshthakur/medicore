import { spawnSync } from 'node:child_process';
import { ROOT } from './path.ts';

// Stop with a failing exit code and a message the caller can act on.
export function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

// Run one root Vite+ script with its output attached to the terminal.
export function runRootScript(script: string) {
  return spawnSync('vp', ['run', script], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, CI: '1', NO_COLOR: '1' },
  });
}

// Run one root Vite+ script and capture its output for a later report.
export function captureRootScript(script: string) {
  return spawnSync('vp', ['run', script], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, CI: '1', NO_COLOR: '1' },
  });
}
