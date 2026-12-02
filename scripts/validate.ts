/**
 * Run the required repository checks and report every result.
 *
 * Usage: `vpx scripts/validate.ts`
 * Commands: `vp run lint`, `typecheck`, `typecheck:scripts`, `format:check`, and `db:check`.
 */
import { runValidation } from './lib/commands.ts';

const checks = ['lint', 'typecheck', 'typecheck:scripts', 'format:check', 'db:check'];
const passed = runValidation(checks);

console.log(passed ? 'Validation passed.' : 'Validation failed.');
process.exitCode = passed ? 0 : 1;
