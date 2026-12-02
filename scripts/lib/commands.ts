import { captureRootScript, fail, runRootScript } from '../util/process.ts';

// Run one root Vite+ script and stop at its first failure.
export function runRequiredRootScript(script: string): void {
  const result = runRootScript(script);

  if (result.error) {
    fail(`Could not run ${script}: ${result.error.message}`);
  }

  if (result.status !== 0) {
    fail(result.signal ? `${script} stopped by signal ${result.signal}.` : `${script} failed with exit code ${result.status ?? 'unknown'}.`);
  }
}

// Run every check, report each result, and continue after failures.
export function runValidation(checks: readonly string[]): boolean {
  let failed = false;

  for (const check of checks) {
    const result = captureRootScript(check);

    if (result.status === 0 && !result.error) {
      console.log(`PASS ${check}`);
      continue;
    }

    failed = true;
    console.error(`FAIL ${check}`);
    if (result.stdout) process.stderr.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
    if (result.error) console.error(result.error.message);
    if (result.signal) console.error(`Terminated by signal: ${result.signal}`);
  }

  return !failed;
}
