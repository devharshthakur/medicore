/**
 * Check workspace package and repository file formatting.
 *
 * Usage: `vpx scripts/format-check.ts`
 * Commands: `turbo run format:check`, then `prettier --check`.
 */
import { checkRepositoryFormatting } from './lib/format.ts';

checkRepositoryFormatting();
