/**
 * @fileoverview
 * @summary The `@tsdocurator/core/doctree` entry point: the comment tree and its parser.
 * @description
 * This barrel is the `com.sun.source.doctree` of tsdocurator. It exports the node types of
 * the comment tree, the tag definitions and registry, the parser, the printer, the
 * reference reader and the `tsdoc.json` reader.
 *
 * | Export                      | Use                                              |
 * | --------------------------- | ------------------------------------------------ |
 * | `parseDocComment`           | One doc comment to a comment tree                |
 * | `printDocComment`           | A comment tree back to text                      |
 * | `parseReference`            | A `{@link}` target to its parts                  |
 * | `formatReference`           | The parts of a reference to the Javadoc form     |
 * | `TagRegistry`, `STANDARD_TAGS` | The known tags                                |
 * | `readTsdocConfig`, `createTagRegistry` | Tags from `tsdoc.json` and plugins    |
 *
 * @example
 * Parse a comment with the tags of a project
 * ```ts
 * import { createTagRegistry, parseDocComment, readTsdocConfig } from '@tsdocurator/core/doctree';
 *
 * const registry = createTagRegistry({ tsdoc: readTsdocConfig(config) });
 * const { comment, diagnostics } = parseDocComment(source, { registry, start, end });
 * ```
 *
 * @see {@linkcode parseDocComment}
 * @author MathAid
 */

export { stripComment, type ICommentText } from './lines/index.ts';
export { parseDocComment, type IParseOptions, type IParseResult } from './parser/index.ts';
export { printDocComment, printInline, type IPrintOptions } from './printer/index.ts';
export {
  formatReference,
  parseReference,
  splitLinkContent,
  type ILinkContent,
  type IReferenceResult,
} from './reference/index.ts';
export { STANDARD_TAGS, TagRegistry, validateTagDefinition } from './tags/index.ts';
export {
  createTagRegistry,
  readTsdocConfig,
  type ICreateRegistryOptions,
  type ITsdocConfig,
  type TTsdocConfigLoader,
} from './tsdoc-config/index.ts';
export {
  NODE_KIND,
  REFERENCE_SYNTAX,
  TAG,
  TAG_PLACEMENT,
  TAG_STANDARD,
  TAG_SYNTAX,
} from './doctree.const.ts';
export type * from './doctree.types.ts';
