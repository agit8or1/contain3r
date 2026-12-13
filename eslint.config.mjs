import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import nounsanitized from 'eslint-plugin-no-unsanitized';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['node_modules/**', 'legacy/vendor/**', 'tests/audit/out/**', 'test-results/**', 'playwright-report/**', 'coverage/**', 'apps/web/dist/**', 'apps/api/dist/**', 'docs/perf/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Legacy app: classic browser script using the bundled Contain3rModel global.
    files: ['legacy/app.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.browser, THREE: 'readonly', Contain3rModel: 'readonly' } },
    plugins: { 'no-unsanitized': nounsanitized },
    rules: {
      'no-unsanitized/property': 'error',
      'no-unsanitized/method': 'error',
      'no-unused-vars': ['error', { args: 'none' }],
      '@typescript-eslint/no-unused-vars': 'off',
    },
  },
  {
    files: ['packages/**/*.ts', 'apps/web/src/**/*.{ts,tsx}'],
    plugins: { 'no-unsanitized': nounsanitized },
    rules: { 'no-unsanitized/property': 'error', 'no-unsanitized/method': 'error' },
  },
  { files: ['apps/web/src/**/*.{ts,tsx}'], languageOptions: { globals: globals.browser } },
  { files: ['scripts/**/*.mjs'], languageOptions: { globals: globals.node } },
  // audit harness: functions passed to page.evaluate() run inside the app page
  { files: ['tests/audit/**/*.js'], rules: { 'no-undef': 'off' } },
  { files: ['tests/**/*.{js,mjs}'], languageOptions: { globals: { ...globals.node, ...globals.browser } }, rules: { '@typescript-eslint/no-require-imports': 'off', 'no-empty': 'off' } },
);
