import globals from 'globals';

const rules = {
  'no-undef': 'error',
  'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
  'no-const-assign': 'error',
  'no-dupe-keys': 'error',
  'no-dupe-args': 'error',
  'no-unreachable': 'error',
  'no-fallthrough': 'error',
  'no-self-assign': 'error',
  'no-redeclare': 'error',
  'no-control-regex': 'error',
  'no-unsafe-finally': 'error',
  'no-eval': 'error',
  'no-implied-eval': 'error',
  'no-new-func': 'error',
  'prefer-const': 'error',
  'no-var': 'error',
  eqeqeq: ['error', 'always'],
};

/** Stored text must never be parsed as HTML. The DOM is built with textContent. */
const noHtmlInjection = {
  'no-restricted-properties': ['error',
    { property: 'innerHTML', message: 'Build DOM nodes with h(). Stored text must not be parsed as HTML.' },
    { property: 'outerHTML', message: 'Build DOM nodes with h().' },
    { property: 'insertAdjacentHTML', message: 'Build DOM nodes with h().' },
    { object: 'document', property: 'write', message: 'Build DOM nodes with h().' },
  ],
};

/** Money and dates go through the shared modules (F-01, S-11). */
const noFloatMoney = {
  'no-restricted-globals': ['error', { name: 'parseFloat', message: 'Use parseMoney from shared/money.js.' }],
};

export default [
  { ignores: ['node_modules/', 'dist/', 'release/', 'test-results/', 'playwright-report/', '.artifacts/', '.dev-data/'] },
  {
    files: ['src/main/**/*.js', 'scripts/**/*.mjs', 'tests/**/*.js', '*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.node },
    rules: { ...rules, ...noFloatMoney },
  },
  {
    files: ['src/shared/**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals['shared-node-browser'] },
    rules: { ...rules, ...noFloatMoney },
  },
  {
    files: ['src/renderer/**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.browser },
    rules: { ...rules, ...noHtmlInjection, ...noFloatMoney },
  },
  {
    files: ['src/preload/**/*.cjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'commonjs', globals: { ...globals.browser, require: 'readonly' } },
    rules,
  },
  {
    files: ['tests/e2e/**/*.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
];
