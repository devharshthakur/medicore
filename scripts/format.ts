import { spawnSync } from 'node:child_process';
import { ROOT } from './util/path.ts';
import { fail } from './util/process.ts';

const PRETTIER_FILES = [
  'package.json',
  'pnpm-workspace.yaml',
  'turbo.json',
  'vite.config.ts',
  'prettier.config.js',
  'scripts/*.ts',
  'scripts/env/*.ts',
  'scripts/git/*.ts',
  'scripts/util/*.ts',
  'scripts/tsconfig.json',
  '.opencode/**/*.ts',
  'README.md',
  'AGENTS.md',
  '.vscode/*.json',
];

function run(command: string, args: string[]): void {
  const result = spawnSync('vpx', [command, ...args], {
    cwd: ROOT,
    stdio: 'inherit',
  });

  if (result.error) {
    fail(`Could not run ${command}: ${result.error.message}`);
  }

  if (result.status !== 0) {
    fail(
      result.signal
        ? `${command} stopped by signal ${result.signal}.`
        : `${command} failed with exit code ${result.status ?? 'unknown'}.`,
    );
  }
}

function runPrettier(mode: '--check' | '--write'): void {
  run('prettier', [
    '--config',
    'prettier.config.js',
    '--ignore-path',
    '.prettierignore',
    mode,
    ...PRETTIER_FILES,
  ]);
}

function formatRepository(): void {
  run('turbo', ['run', 'format']);
  runPrettier('--write');
}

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
