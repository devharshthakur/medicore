import { createBaseConfig } from '@medcore/eslint-config';

export default createBaseConfig({
  tsconfigRootDir: import.meta.dirname,
  ignores: ['.data/**', 'public/**'],
});
