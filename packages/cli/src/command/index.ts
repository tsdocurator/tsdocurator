/**
 * @fileoverview
 * @summary What the commands share: the command line, where a command writes, and what it reads from the root.
 * @description
 * ```text
 *   run --> ICommand --> buildCommand, i18nCommand, releasesCommand, and the small commands
 * ```
 *
 * The module is internal: {@linkcode run} is the public function.
 * @author MathAid
 */

export { BOTH_FOLDERS } from './command.const.ts';
export { appProblem, outFolder, rootManifest, shownPath } from './command.ts';
export type { IBuildDefaults, ICommand, ICommandValues } from './command.types.ts';
