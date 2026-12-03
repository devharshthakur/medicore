/**
 * Format workspace packages and repository files.
 *
 * Usage: `vpx scripts/format.ts [check]`
 * Commands: `turbo run format` and `prettier --write`; with `check`, uses `format:check` and `prettier --check`.
 */
import { spawnSync } from 'node:child_process';
import { ROOT } from './util/path.ts';
import { fail } from './util/process.ts';

const PRETTIER_FILES = ['package.json', 'pnpm-workspace.yaml', 'turbo.json', 'vite.config.ts', 'prettier.config.js', 'scripts/*.ts', 'scripts/env/*.ts', 'scripts/git/*.ts', 'scripts/util/*.ts', 'scripts/tsconfig.json', 'README.md', 'AGENTS.md', '.vscode/*.json'];

// Run a locally installed Vite+ binary from the repository root.
function run(command: string, args: string[]): void {
  const result = spawnSync('vpx', [command, ...args], {
    cwd: ROOT,
    stdio: 'inherit',
  });

  if (result.error) {
    fail(`Could not run ${command}: ${result.error.message}`);
  }

  if (result.status !== 0) {
    fail(result.signal ? `${command} stopped by signal ${result.signal}.` : `${command} failed with exit code ${result.status ?? 'unknown'}.`);
  }
}

// Run the shared Prettier pass over root configuration and script files.
function runPrettier(mode: '--check' | '--write'): void {
  run('prettier', ['--config', 'prettier.config.js', '--ignore-path', '.prettierignore', mode, ...PRETTIER_FILES]);
}

// Format workspace packages and root files.
function formatRepository(): void {
  run('turbo', ['run', 'format']);
  runPrettier('--write');
}

// Check workspace packages and root files without changing them.
function checkRepositoryFormatting(): void {
  run('turbo', ['run', 'format:check']);
  runPrettier('--check');
}

const mode = process.argv[2];

if (mode === 'check') {
  checkRepositoryFormatting();
} else if (mode === undefined) {
  formatRepository();
} else {
  fail('Usage: vpx scripts/format.ts [check]');
}
