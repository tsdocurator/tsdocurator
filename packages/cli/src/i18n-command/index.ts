/**
 * @fileoverview
 * @summary The command `i18n extract`: it writes the translation catalog of each target locale.
 * @description
 * ```text
 *   the text of the docs   --+
 *                            +--> new, stale and obsolete parts --> <catalogs>/<locale>.json
 *   the catalog of before  --+
 * ```
 *
 * The command keeps each translation. It also says which whole-file translations are older than
 * their source.
 *
 * The module is internal: {@linkcode run} is the public function.
 * @author MathAid
 */

export { i18nCommand } from './i18n-command.ts';
