/**
 * Validate the root .env for the selected command groups.
 *
 * Usage: `vpx scripts/env/index.ts <group> [<group> ...]`
 * Groups: `web`, `api`, `db`, and `docker`.
 */
import { validateEnvironment } from '../lib/env.ts';

validateEnvironment(process.argv.slice(2));
