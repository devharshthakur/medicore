import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: /^#utils\/(.*)$/, replacement: `${root}server/utils/$1` },
      { find: /^#services\/(.*)$/, replacement: `${root}server/services/$1` },
      { find: /^#errors\/(.*)$/, replacement: `${root}server/errors/$1` },
      { find: /^#server\/(.*)$/, replacement: `${root}server/$1` },
      { find: /^#\/(.*)$/, replacement: `${root}$1` },
    ],
  },
  test: {
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
