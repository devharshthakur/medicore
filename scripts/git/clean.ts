/**
 * Delete Git branches locally and on every configured remote.
 *
 * Usage: `vpx scripts/git/clean.ts [branch ...]`
 * Commands: `git branch -D` and `git push --delete`.
 */
import { cleanGitBranches } from '../lib/git.ts';

cleanGitBranches(process.argv.slice(2));
