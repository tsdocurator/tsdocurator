/**
 * @fileoverview
 * @summary The constants of the templates.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

import type { IFrameworkFacts, TFramework } from './template.types.ts';

/**
 * @summary The facts that all the frameworks on Vite share.
 */
export const ON_VITE = Object.freeze({
  document: 'index.html',
  entry: 'ts',
  bundler: 'vite',
} as const);

/**
 * @summary The first layers of all the frameworks on Vite. The files of a later layer win.
 * @type {readonly string[]}
 */
export const VITE_LAYERS = Object.freeze(['shared', 'vite'] as const);

/**
 * @summary The facts of each framework.
 */
export const FACTS = Object.freeze({
  /** Plain TypeScript. */
  vanilla: Object.freeze({
    ...ON_VITE,
    shell: 'src/page.ts',
    layers: Object.freeze([...VITE_LAYERS, 'vanilla']),
  }),
  /** Vue. */
  vue: Object.freeze({
    ...ON_VITE,
    shell: 'src/App.vue',
    layers: Object.freeze([...VITE_LAYERS, 'vue']),
  }),
  /** React. */
  react: Object.freeze({
    ...ON_VITE,
    entry: 'tsx',
    shell: 'src/App.tsx',
    layers: Object.freeze([...VITE_LAYERS, 'react']),
  }),
  /** Svelte. */
  svelte: Object.freeze({
    ...ON_VITE,
    shell: 'src/App.svelte',
    layers: Object.freeze([...VITE_LAYERS, 'svelte']),
  }),
  /** Astro. Each page has a document of its own. */
  astro: Object.freeze({
    entry: 'ts',
    shell: 'src/layouts/Docs.astro',
    document: 'src/pages/',
    bundler: 'vite',
    layers: Object.freeze(['shared', 'astro']),
  }),
  /** Angular, with the builder of its CLI. */
  angular: Object.freeze({
    entry: 'ts',
    shell: 'src/app/app.html',
    document: 'index.html',
    bundler: 'angular-cli',
    layers: Object.freeze(['shared', 'angular']),
  }),
} as const satisfies Record<string, IFrameworkFacts>);

/**
 * @summary The frameworks that have a template.
 * @type {readonly TFramework[]}
 * @public
 */
export const FRAMEWORKS: readonly TFramework[] = Object.freeze(Object.keys(FACTS) as TFramework[]);

/** The part of the README about servers. Each layer with a document has one. */
export const HOSTING = '_hosting.md';
