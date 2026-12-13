import eslintConfigPrettier from 'eslint-config-prettier/flat';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

const DEFAULT_IGNORES = [
  '.output/**',
  '.nitro/**',
  '.cache/**',
  '.turbo/**',
  'dist/**',
  'coverage/**',
];

export function createBaseConfig({ tsconfigRootDir, ignores = [] } = {}) {
  return defineConfig(
    {
      ignores: [...DEFAULT_IGNORES, ...ignores],
    },
    ...(tsconfigRootDir
      ? [
          {
            languageOptions: {
              parserOptions: {
                tsconfigRootDir,
              },
            },
          },
        ]
      : []),
    tseslint.configs.recommended,
    eslintConfigPrettier,
  );
}
