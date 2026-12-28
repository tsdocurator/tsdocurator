/**
 * @fileoverview
 * @summary The types of the parser of doc comments.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IDocComment, IDocDiagnostic } from '../doctree.types.ts';
import type { TagRegistry } from '../tags/index.ts';

/**
 * @summary The options of {@linkcode parseDocComment}.
 * @description
 * Give `start` and `end` to parse one comment inside a whole source file. The ranges of
 * the nodes are then offsets in the file.
 * @public
 */
export interface IParseOptions {
  /** The tag definitions to use. Default: a registry with the standard tags. */
  readonly registry?: TagRegistry;
  /** The offset of `/**` in the source. Default: `0`. */
  readonly start?: number;
  /** The offset after the closing delimiter. Default: the length of the source. */
  readonly end?: number;
}

/**
 * @summary The result of {@linkcode parseDocComment}.
 * @public
 */
export interface IParseResult {
  /** The comment tree. It is empty when the text is not a doc comment. */
  readonly comment: IDocComment;
  /** The problems that the parser found, in the order it found them. */
  readonly diagnostics: readonly IDocDiagnostic[];
}

/**
 * @summary The state of one parse: the stripped text, the offset map, the tags and the problems.
 */
export interface IContext {
  /** The text of the comment, with no delimiters or line prefixes. */
  readonly doc: string;
  /** Maps an offset in `doc` to an offset in the source. */
  readonly toSource: (offset: number) => number;
  /** The tag definitions. */
  readonly registry: TagRegistry;
  /** The problems found so far. */
  readonly diagnostics: IDocDiagnostic[];
}

/**
 * @summary The start of a block tag in the stripped text.
 */
export interface ITagStart {
  /** The offset of `@` in the stripped text. */
  readonly at: number;
  /** The tag name, without `@`. */
  readonly name: string;
}

/**
 * @summary The line that closes a code fence.
 */
export interface IFenceLine {
  /** The offset of the first character of the line. */
  readonly lineStart: number;
  /** The offset of the end of the line. */
  readonly lineEnd: number;
}
