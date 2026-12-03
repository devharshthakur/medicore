// Stop with a failing exit code and a message the caller can act on.
export function fail(message: string): never {
  console.error(message);
  process.exit(1);
}
