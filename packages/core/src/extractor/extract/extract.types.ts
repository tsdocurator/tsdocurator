/**
 * @fileoverview
 * @summary The types of the extractor.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { TagRegistry } from '../../doctree/tags/index.ts';
import type { IProjectExtraction } from '../../model/model.types.ts';

/**
 * @summary The options of {@linkcode extractProgram}.
 * @public
 */
export interface IExtractOptions {
  /** The folder of the project config. Only files in this folder belong to the project. */
  readonly projectDir: string;
  /** The tag definitions for the doc comments. Default: the standard tags. */
  readonly registry?: TagRegistry;
  /** Also read the top-level declarations that no module exports. Default: `false`. */
  readonly includeNonExported?: boolean;
}

/**
 * @summary The part of an {@linkcode IProjectExtraction} that the extractor makes.
 * @description The program package adds the project path, the TypeScript version, the status and the compile errors.
 * @public
 */
export type TProgramContents = Pick<IProjectExtraction, 'modules' | 'symbols' | 'docProblems'>;
