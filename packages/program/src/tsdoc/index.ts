/**
 * @fileoverview
 * @summary The `tsdoc.json` of a project: finds the file, reads it with its `extends`, and builds the tag registry.
 * @description
 * A `tsdoc.json` file defines the tags of a project that no standard defines. The file is
 * the one of TSDoc, so ESLint and API Extractor read it too.
 *
 * ```text
 *   packages/api/tsconfig.json     1. packages/api/tsdoc.json
 *                                  2. packages/tsdoc.json
 *                                  3. tsdoc.json                 (the workspace root: the last place)
 * ```
 *
 * The nearest file wins, and it does not merge with the files above it. To use the tags of
 * another file, name it in `extends`. An entry of `extends` is a relative path, or the path
 * of a file in a package, for example `@company/tsdoc/tsdoc.json`.
 *
 * @example
 * The registry of a project
 * ```ts
 * const tags = readProjectTags(ts, 'C:/work/packages/api', { root: 'C:/work' });
 * // tags.registry knows the tags of the nearest tsdoc.json
 * ```
 * @author MathAid
 */

export { findTsdocFile } from './tsdoc.io.ts';
export { readProjectTags } from './tsdoc.ts';
export { TSDOC_FILE } from './tsdoc.const.ts';
export type { IProjectTags, IProjectTagsOptions } from './tsdoc.types.ts';
