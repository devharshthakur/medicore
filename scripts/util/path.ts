import { fileURLToPath } from 'node:url';

// Repository paths shared by the scripts.
export const ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const ROOT_ENV_FILE = fileURLToPath(new URL('../../.env', import.meta.url));
export const ROOT_ENV_EXAMPLE_FILE = fileURLToPath(new URL('../../.env.example', import.meta.url));
