// Deletes unwanted Git branches locally and on every configured remote.
//
// Usage: vpx scripts/git/clean.ts [branch ...]
//
// `dev` and `main` are always kept; every extra argument is another branch to
// keep. Deleting a branch is destructive: commits that exist only on it are lost.

import { execFileSync } from 'node:child_process';

const ALWAYS_KEEP = ['dev', 'main'];

// Run Git quietly and return its trimmed standard output.
function git(args: string[]): string {
  return execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  }).trim();
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

// Keep the final line of Git's error output, which names the actual problem.
function errorDetail(error: unknown): string {
  if (error !== null && typeof error === 'object' && 'stderr' in error) {
    const stderr = String(error.stderr).trim();
    const lastLine = stderr.split('\n').filter(Boolean).at(-1);
    if (lastLine !== undefined) return lastLine;
  }

  return error instanceof Error ? error.message : String(error);
}

function splitLines(output: string): string[] {
  return output === '' ? [] : output.split('\n');
}

function localBranches(): string[] {
  return splitLines(git(['for-each-ref', 'refs/heads/', '--format=%(refname:short)']));
}

function remotes(): string[] {
  return splitLines(git(['remote']));
}

// Read every remote head before deleting anything, so an unreachable remote
// stops the run before local branches are removed.
function remoteBranches(remote: string): string[] {
  return splitLines(git(['ls-remote', '--heads', remote]))
    .map((line) => line.split('\t')[1] ?? '')
    .filter((ref) => ref.startsWith('refs/heads/'))
    .map((ref) => ref.slice('refs/heads/'.length));
}

function currentBranch(): string | null {
  try {
    const branch = git(['symbolic-ref', '--quiet', '--short', 'HEAD']);
    return branch === '' ? null : branch;
  } catch {
    return null;
  }
}

function main(): void {
  try {
    if (git(['rev-parse', '--is-inside-work-tree']) !== 'true') {
      fail('Not inside a Git working tree.');
    }
  } catch {
    fail('Not inside a Git working tree.');
  }

  const keep = new Set([...ALWAYS_KEEP, ...process.argv.slice(2)]);
  const local = localBranches();
  const remoteHeads = remotes().map((remote) => ({ remote, branches: remoteBranches(remote) }));
  const branch = currentBranch();

  // A checked-out branch cannot be deleted, so move to a kept branch first.
  // Refuse when that would carry uncommitted work along.
  if (branch !== null && !keep.has(branch)) {
    const target = [...keep].find((name) => local.includes(name));

    if (target === undefined) {
      fail(`Cannot delete the current branch '${branch}': none of the kept branches (${[...keep].join(', ')}) exists locally.`);
    }

    if (git(['status', '--porcelain']) !== '') {
      fail(`Cannot leave the current branch '${branch}': the working tree has uncommitted changes. Commit or stash them first.`);
    }

    git(['switch', target]);
    console.log(`Switched from '${branch}' to '${target}'.`);
  }

  const failures: string[] = [];

  for (const name of local) {
    if (keep.has(name)) continue;

    try {
      git(['branch', '-D', '--', name]);
      console.log(`Deleted local branch '${name}'.`);
    } catch (error) {
      failures.push(`local '${name}': ${errorDetail(error)}`);
      console.error(`Could not delete local branch '${name}': ${errorDetail(error)}`);
    }
  }

  for (const { remote, branches } of remoteHeads) {
    for (const name of branches) {
      if (keep.has(name)) continue;

      try {
        git(['push', '--delete', remote, `refs/heads/${name}`]);
        console.log(`Deleted remote branch '${remote}/${name}'.`);
      } catch (error) {
        failures.push(`remote '${remote}/${name}': ${errorDetail(error)}`);
        console.error(`Could not delete remote branch '${remote}/${name}': ${errorDetail(error)}`);
      }
    }
  }

  if (failures.length > 0) {
    fail(`\n${failures.length} branch(es) could not be deleted.`);
  }
}

main();
