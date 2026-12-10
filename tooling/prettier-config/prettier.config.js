const config = {
  printWidth: 80,
  tabWidth: 2,
  semi: true,
  singleQuote: true,
  trailingComma: 'all',
  bracketSameLine: false,
  endOfLine: 'lf',
  vueIndentScriptAndStyle: true,
  overrides: [
    {
      files: '*.vue',
      options: {
        printWidth: 100,
      },
    },
  ],
};

export default config;
