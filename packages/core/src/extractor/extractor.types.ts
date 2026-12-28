/**
 * @fileoverview
 * @summary The state of one extraction, which each module of the extractor gets.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type * as TS from 'typescript';

import type { IDocComment } from '../doctree/doctree.types.ts';
import type { TagRegistry } from '../doctree/tags/index.ts';
import type { IDocProblem, ITypeData, TSymbolId } from '../model/model.types.ts';

/**
 * @summary The state of one extraction.
 */
export interface IContext {
  /** The TypeScript module of the project. */
  readonly ts: typeof TS;
  /** The type checker of the program. */
  readonly checker: TS.TypeChecker;
  /** The program. */
  readonly program: TS.Program;
  /** The folder of the project config, with `/` separators and a `/` at the end. */
  readonly root: string;
  /** The tag definitions for the doc comments. */
  readonly registry: TagRegistry | undefined;
  /** The symbols found so far, by id. */
  readonly symbols: Map<TSymbolId, ITypeData>;
  /** The ids that the extractor has started, so a cycle does not loop. */
  readonly started: Set<TSymbolId>;
  /** The doc comment problems found so far. */
  readonly docProblems: IDocProblem[];
  /** What the checker found for each link tag, by file name and source offset (`file#offset`). */
  readonly checkerLinks: Map<string, ICheckerTarget>;
  /** The comments parsed so far, by file name and start offset, so a comment is parsed once and its problems are kept once. */
  readonly comments: Map<string, IDocComment>;
  /** The start of the comment that describes each file, by file name. `undefined` when a file has none. */
  readonly overviews: Map<string, number | undefined>;
}

/**
 * @summary What the checker found for one name: a project symbol or an outside declaration.
 */
export interface ICheckerTarget {
  /** The symbol, when the project declares it. */
  readonly target?: TSymbolId;
  /** The package path of the declaration, when it is outside the project. */
  readonly external?: string;
  /** The provisional id of a declaration in another project of the workspace, with an absolute path. */
  readonly foreign?: string;
}
