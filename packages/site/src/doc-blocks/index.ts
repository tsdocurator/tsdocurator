/**
 * @fileoverview
 * @summary Writes the tags of a comment that come after its description, and the badges.
 * @description
 * The page of a symbol and the page of a module show the same tags in the same way:
 *
 * | Part         | Tags                                                                        |
 * | ------------ | --------------------------------------------------------------------------- |
 * | Badges       | `@deprecated`, `@beta`, `@alpha`, `@experimental`, `@internal`, `@since`     |
 * | Callout      | The text of `@deprecated`                                                   |
 * | Lists        | `@template`, `@returns`, `@throws`, `@defaultValue`, `@note`, the tags of the project, `@see`, `@version`, `@license`, `@copyright`, `@author` |
 * | Code         | `@example`                                                                  |
 *
 * An entry with no text, such as `@returns {number}`, is not on the page, because the signature
 * shows the type. The parameters are in `symbol-page`, because they need the signature.
 *
 * The module is internal: `generateSite` is the public function.
 * @author MathAid
 */

export { badgesHtml, blocksHtml, deprecatedHtml } from './doc-blocks.ts';
export type { IBadgeSource } from './doc-blocks.types.ts';
export { sinceOf } from './doc-blocks.utils.ts';
