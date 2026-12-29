/**
 * @fileoverview
 * @summary The ESLint flat config of the repository.
 * @description
 * The config applies the recommended JavaScript and TypeScript rules, the naming convention
 * (`docs/CONVENTIONS.md` 2.1), and the internal rules of `@tsdocurator/eslint-plugin-internal`. In
 * the source of a package, a global with an effect is only in an I/O file.
 * No rule needs the types of the compiler, so ESLint makes no TypeScript program. The fixtures
 * are test inputs, so the config does not lint them.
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
      '**/.wrangler/**',
      // Other checkouts of this repository. Each one has its own checks.
      '.claude/worktrees/**',
      '.*-check/**',
      'coverage/**',
      'fixtures/**',
      'docs/**',
      // The templates are projects of their own, with their own TypeScript config.
      'packages/app/templates/**',
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // The browser scripts of the site are classic scripts, outside the TypeScript project.
    files: ['packages/*/assets/**/*.js'],
    languageOptions: {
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
        navigator: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        requestAnimationFrame: 'readonly',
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
    // The sign-in of the website of tsdocurator. It runs in the browser.
    files: ['tools/docs-site/sign-in.js'],
    languageOptions: { globals: { fetch: 'readonly', location: 'readonly' } },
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
      'internal/field-docs': 'error',
      // `I` for an interface, `T` for a type alias and for a type parameter.
      '@typescript-eslint/naming-convention': [
        'error',
        { selector: 'interface', format: ['PascalCase'], prefix: ['I'] },
        { selector: 'typeAlias', format: ['PascalCase'], prefix: ['T'] },
        {
          selector: 'typeParameter',
          format: ['PascalCase'],
          custom: { regex: '^T([A-Z]|$)', match: true },
        },
      ],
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
  {
    // A global with an effect is I/O, so it is only in the I/O file of its module. A worker and an
    // entry with no export are I/O too.
    files: ['packages/*/src/**/*.ts'],
    ignores: ['**/*.io.ts', '**/*.worker.ts', 'packages/*/src/bin/**'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...[
          'console',
          'fetch',
          'process',
          'queueMicrotask',
          'setImmediate',
          'setInterval',
          'setTimeout',
          'WebSocket',
          'Worker',
        ].map((name) => ({ name, message: 'It has an effect. Use it in a *.io.ts file.' })),
      ],
    },
  },
);
