/**
 * @fileoverview
 * @summary The ESLint flat config of the repository.
 * @description
 * The config applies the recommended JavaScript and TypeScript rules, type-aware linting
 * through the TypeScript project service, and the internal rules of
 * `@tsdocurator/eslint-plugin-internal`. The fixtures and the rule-test fixture are test
 * inputs, so the config does not lint them.
 * @author MathAid
 */

import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

import internal from '@tsdocurator/eslint-plugin-internal';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '.docs/**',
      // Other checkouts of this repository. Each one has its own checks.
      '.claude/worktrees/**',
      '.*-check/**',
      'coverage/**',
      'fixtures/**',
      'docs/**',
      'tools/*/test/fixture/**',
      // The templates are projects of their own, with their own TypeScript config.
      'packages/app/templates/**',
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ['eslint.config.js'],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    // The browser scripts of the site are classic scripts, outside the TypeScript project.
    files: ['packages/*/assets/**/*.js'],
    ...tseslint.configs.disableTypeChecked,
    languageOptions: {
      ...tseslint.configs.disableTypeChecked.languageOptions,
      sourceType: 'script',
      globals: {
        window: 'readonly',
        document: 'readonly',
        history: 'readonly',
        HTMLElement: 'readonly',
        URLSearchParams: 'readonly',
        location: 'readonly',
        fetch: 'readonly',
        URL: 'readonly',
        HTMLScriptElement: 'readonly',
        localStorage: 'readonly',
        AbortController: 'readonly',
      },
    },
  },
  {
    // The news reader, the enhanced layer, the playground and the client of a framework project are ES modules.
    files: [
      'packages/app/assets/client.js',
      'packages/site/assets/js/news.js',
      'packages/site/assets/js/enhanced.js',
      'packages/site/assets/js/playground.js',
      'packages/site/assets/js/runner-client.js',
      'packages/site/assets/js/sign-in.js',
    ],
    languageOptions: {
      sourceType: 'module',
      globals: {
        DOMParser: 'readonly',
        Element: 'readonly',
        localStorage: 'readonly',
        console: 'readonly',
        Worker: 'readonly',
        navigator: 'readonly',
        sessionStorage: 'readonly',
        AbortController: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
      },
    },
  },
  {
    // The scripts of the sandboxed frame. The frame has no other script of tsdocurator.
    files: [
      'packages/runner-protocol/assets/console-format.js',
      'packages/runner-protocol/assets/playground-frame.js',
    ],
    languageOptions: {
      globals: {
        console: 'writable',
        navigator: 'readonly',
        performance: 'readonly',
        setTimeout: 'readonly',
        Blob: 'readonly',
        Document: 'readonly',
        Element: 'readonly',
        History: 'readonly',
        ResizeObserver: 'readonly',
      },
    },
  },
  {
    // The search worker is a classic worker script.
    files: ['packages/site/assets/js/search-worker.js'],
    languageOptions: {
      globals: { self: 'readonly', importScripts: 'readonly' },
    },
  },
  {
    files: ['**/*.ts'],
    plugins: { internal },
    rules: {
      'internal/i-prefix': 'error',
      'internal/field-docs': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
);
