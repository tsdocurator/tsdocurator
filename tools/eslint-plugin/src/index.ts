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
 * | `internal/field-docs` | Section 3, a doc comment on every field |
 *
 * @example
 * Load the plugin in the root flat config
 * ```js
 * import internal from '@tsdocurator/eslint-plugin-internal';
 *
 * export default [{ plugins: { internal }, rules: { 'internal/i-prefix': 'error' } }];
 * ```
 *
 * @see {@linkcode iPrefix}
 * @author MathAid
 */

import { fieldDocs } from './rules/field-docs.ts';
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
  /** The name of the plugin, for ESLint messages and caching. */
  meta: { name: '@tsdocurator/eslint-plugin-internal' },
  /** The rules of the plugin, by name. */
  rules: {
    /** Section 2.1 of the conventions: the `I` prefix. */
    'i-prefix': iPrefix,
    /** Section 3 of the conventions: a doc comment on every field. */
    'field-docs': fieldDocs,
  },
};

export default plugin;
export { fieldDocs, iPrefix };
