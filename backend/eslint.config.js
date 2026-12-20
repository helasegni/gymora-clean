// Configuration ESLint du backend (Node.js)
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['data/**'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { globals: globals.node },
    rules: { 'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }] },
  },
];
