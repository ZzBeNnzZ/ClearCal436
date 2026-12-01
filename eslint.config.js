import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import boundaries from 'eslint-plugin-boundaries'

const el = (type, extra = {}) => ({ to: { element: { type, ...extra } } })

// Layer rules from SPEC §9.2. `features/*` may reach another feature only via its index.ts.
const layerPolicies = [
  { from: { element: { type: 'core' } }, allow: [el('core')] },
  { from: { element: { type: 'data' } }, allow: [el('core'), el('data')] },
  { from: { element: { type: 'state' } }, allow: [el('core'), el('data'), el('state')] },
  { from: { element: { type: 'shared' } }, allow: [el('shared')] },
  {
    from: { element: { type: 'feature' } },
    allow: [el('core'), el('state'), el('shared'), el('feature', { fileInternalPath: 'index.{ts,tsx}' })],
  },
  {
    from: { element: { type: 'app' } },
    allow: [el('app'), el('core'), el('data'), el('state'), el('shared'), el('feature', { fileInternalPath: 'index.{ts,tsx}' })],
  },
  { from: { element: { type: 'test' } }, allow: [el('core'), el('data'), el('state'), el('shared'), el('test'), el('app'), el('feature')] },
]

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'playwright-report', 'test-results', 'node_modules'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.strictTypeChecked],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh, boundaries },
    extends: [jsxA11y.flatConfigs.strict],
    settings: {
      'import/resolver': { node: { extensions: ['.ts', '.tsx'] } },
      'boundaries/elements': [
        { type: 'app', pattern: 'src/app' },
        { type: 'core', pattern: 'src/core' },
        { type: 'data', pattern: 'src/data' },
        { type: 'state', pattern: 'src/state' },
        { type: 'feature', pattern: 'src/features/*', capture: ['featureName'] },
        { type: 'shared', pattern: 'src/shared' },
        { type: 'test', pattern: 'src/test' },
      ],
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      'boundaries/dependencies': ['error', { default: 'disallow', policies: layerPolicies }],
      'no-restricted-globals': [
        'error',
        { name: 'localStorage', message: 'Use CalendarRepository (src/data/repository). Components never touch storage.' },
        { name: 'sessionStorage', message: 'Use CalendarRepository (src/data/repository). Components never touch storage.' },
      ],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    // The LocalStorage adapter is the only place allowed to touch browser storage.
    files: ['src/data/repository/LocalStorageRepository.ts'],
    rules: { 'no-restricted-globals': 'off' },
  },
  {
    // Tests may import feature internals directly.
    files: ['src/**/__tests__/**', 'src/**/*.test.{ts,tsx}'],
    rules: { 'boundaries/dependencies': 'off' },
  },
  {
    files: ['eslint.config.js'],
    extends: [tseslint.configs.disableTypeChecked],
  },
)
