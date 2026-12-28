/**
 * @fileoverview
 * @summary Splits a Markdown document into its text parts, and puts the translations of the parts in place (milestone M8.3).
 * @description
 * A text part is the inline text of one block: a heading, a paragraph, an item of a list or
 * a cell of a table. The structure of the document always comes from the source, so a
 * translation cannot break it, and a change to one item of a list touches one part only.
 *
 * ```text
 *   ## Install            --> "Install"                      part
 *   Run `pnpm i`,         --> "Run `pnpm i`, then build."    part, one line
 *   then build.
 *   | `a` | Yes |         --> "Yes"                          part. A cell with only code is none
 *   ```ts ... ```         -->                                never a part
 *   <p align="center">    -->                                never a part
 * ```
 *
 * A translation is text from outside the repository (R-21). Its HTML is text too, except
 * formatting elements with no attributes, such as `<kbd>`, which cannot run a script.
 *
 * @example
 * List the parts of a document
 * ```ts
 * documentParts('# Start\n\nRun `pnpm i`.\n'); // ['Start', 'Run `pnpm i`.']
 * ```
 * @author MathAid
 */

export {
  alignHeadings,
  documentHash,
  documentHeading,
  documentParts,
  hasPart,
  inlineText,
  isTitle,
  partText,
  translateTokens,
} from './translate.ts';
export type {
  IHeadingMeta,
  IHeadingPlace,
  IMarkdownPartCount,
  IMarkdownTranslation,
  IPartOptions,
} from './translate.types.ts';
