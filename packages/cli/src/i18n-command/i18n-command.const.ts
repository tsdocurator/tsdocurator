/**
 * @fileoverview
 * @summary The constants of the command `i18n extract`.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type { TTranslationState } from '@tsdocurator/core/model';

/**
 * @summary What `i18n extract` says about a whole-file translation, by its state, with the hash of the source.
 * @type {Readonly<Record<TTranslationState, (hash: string) => string>>}
 */
export const WHOLE_FILE: Readonly<Record<TTranslationState, (hash: string) => string>> =
  Object.freeze({
    /** The source did not change. */
    current: () => ' is up to date.',
    /** The source changed. */
    outdated: (hash) =>
      ` is older than its source. Check it, then set sourceHash: "${hash}" in its front matter.`,
    /** The front matter has no hash. */
    unknown: (hash) =>
      `. To know when its source changes, set sourceHash: "${hash}" in its front matter.`,
  });
