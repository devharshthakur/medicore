/**
 * Format workspace packages and repository files.
 *
 * Usage: `vpx scripts/format.ts`
 * Commands: `turbo run format`, then `prettier --write`.
 */
import { formatRepository } from './lib/format.ts';

formatRepository();
