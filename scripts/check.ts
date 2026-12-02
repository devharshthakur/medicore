/**
 * Run the CI validation pipeline and produce a production build.
 *
 * Usage: `vpx scripts/check.ts`
 * Commands: `vp run agent:validate`, then `vp run build`.
 */
import { runRequiredRootScript } from './lib/commands.ts';
import { prepareCiEnvironment } from './lib/env.ts';

prepareCiEnvironment();
runRequiredRootScript('agent:validate');
runRequiredRootScript('build');
