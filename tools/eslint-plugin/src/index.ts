/**
 * @fileoverview
 * @summary The internal ESLint plugin of this repository.
 * @description
 * This plugin holds the lint rules that enforce `docs/CONVENTIONS.md`. It is private and is
 * not published. The root `eslint.config.js` loads it under the name `internal`.
 *
 * | Rule                  | Convention                         |
 * | --------------------- | ---------------------------------- |
 * | `internal/i-prefix`   | Section 2.1, the `I` prefix         |
 *
 * @example
 * Load the plugin in the root flat config
 * ```js
 * import internal from '@altjsdoc/eslint-plugin-internal';
 *
 * export default [{ plugins: { internal }, rules: { 'internal/i-prefix': 'error' } }];
 * ```
 *
 * @see {@linkcode iPrefix}
 * @author MathAid
 */

import { iPrefix } from './rules/i-prefix.ts';

/**
 * @summary The plugin object that ESLint loads.
 * @description
 * The object has the `meta` data of the plugin and its `rules`. Register it in the
 * `plugins` field of a flat config.
 * @type {{ meta: { name: string }, rules: Record<string, unknown> }}
 * @public
 */
const plugin = {
  meta: { name: '@altjsdoc/eslint-plugin-internal' },
  rules: {
    'i-prefix': iPrefix,
  },
};

export default plugin;
export { iPrefix };
