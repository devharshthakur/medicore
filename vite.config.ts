import { defineConfig } from 'vite-plus';

const oxcDisabled = false as never;

export default defineConfig({
  check: {
    fmt: false,
    lint: false,
  },
  fmt: oxcDisabled,
  lint: oxcDisabled,
  staged: {
    'apps/web/**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx,vue}': [
      'eslint --fix',
      'prettier --config apps/web/prettier.config.js --ignore-path apps/web/.prettierignore --write',
    ],
    'apps/api/**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx}': [
      'eslint --fix',
      'prettier --config apps/api/prettier.config.js --ignore-path apps/api/.prettierignore --write',
    ],
    'apps/shared/**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx}': [
      'eslint --fix',
      'prettier --config apps/shared/prettier.config.js --ignore-path apps/shared/.prettierignore --write',
    ],
    'packages/auth/**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx}': [
      'eslint --fix',
      'prettier --config packages/auth/prettier.config.js --ignore-path packages/auth/.prettierignore --write',
    ],
    'packages/organization/**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx}': [
      'eslint --fix',
      'prettier --config packages/organization/prettier.config.js --ignore-path packages/organization/.prettierignore --write',
    ],
    'packages/db/**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx}': [
      'eslint --fix',
      'prettier --config packages/db/prettier.config.js --ignore-path packages/db/.prettierignore --write',
    ],
    'seed/**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx}': [
      'eslint --fix',
      'prettier --config seed/prettier.config.js --ignore-path seed/.prettierignore --write',
    ],
    'apps/web/**/*.{json,jsonc,md,css,scss,html,yml,yaml}':
      'prettier --config apps/web/prettier.config.js --ignore-path apps/web/.prettierignore --write',
    'apps/api/**/*.{json,jsonc,md,css,scss,html,yml,yaml}':
      'prettier --config apps/api/prettier.config.js --ignore-path apps/api/.prettierignore --write',
    'apps/shared/**/*.{json,jsonc,md,css,scss,html,yml,yaml}':
      'prettier --config apps/shared/prettier.config.js --ignore-path apps/shared/.prettierignore --write',
    'packages/auth/**/*.{json,jsonc,md,css,scss,html,yml,yaml}':
      'prettier --config packages/auth/prettier.config.js --ignore-path packages/auth/.prettierignore --write',
    'packages/organization/**/*.{json,jsonc,md,css,scss,html,yml,yaml}':
      'prettier --config packages/organization/prettier.config.js --ignore-path packages/organization/.prettierignore --write',
    'packages/db/**/*.{json,jsonc,md,css,scss,html,yml,yaml}':
      'prettier --config packages/db/prettier.config.js --ignore-path packages/db/.prettierignore --write',
    'seed/**/*.{json,jsonc,md,css,scss,html,yml,yaml}':
      'prettier --config seed/prettier.config.js --ignore-path seed/.prettierignore --write',
    'tooling/**/*.{js,mjs,cjs,ts,mts,cts,json,jsonc,md,yml,yaml}':
      'prettier --config prettier.config.js --ignore-path .prettierignore --write',
    'apps/docs/.vitepress/**/*.{js,mjs,ts,mts,json}':
      'prettier --config prettier.config.js --ignore-path .prettierignore --write',
    'apps/docs/package.json':
      'prettier --config prettier.config.js --ignore-path .prettierignore --write',
    'scripts/**/*.{ts,json}':
      'prettier --config prettier.config.js --ignore-path .prettierignore --write',
    './*.{js,mjs,cjs,jsx,ts,mts,cts,tsx}':
      'prettier --config prettier.config.js --ignore-path .prettierignore --write',
    './*.{json,jsonc,md,css,scss,html,yml,yaml}':
      'prettier --config prettier.config.js --ignore-path .prettierignore --write',
    '.vscode/*.json':
      'prettier --config prettier.config.js --ignore-path .prettierignore --write',
  },
});
