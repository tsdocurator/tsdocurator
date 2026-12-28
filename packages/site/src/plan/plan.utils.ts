/**
 * @fileoverview
 * @summary The helpers of the plan of the pages.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import {
  MODIFIER,
  type IDocModel,
  type IDocSymbol,
  type IExampleFile,
} from '@tsdocurator/core/model';

/**
 * @summary Tells if a member is private: it has the `private` modifier or a `#` name.
 * @description
 * As in Javadoc, private members are not part of the API. The pages do not show them, and
 * links to them are plain text.
 * @param {IDocSymbol} member The member.
 * @returns {boolean} `true` when the member is private.
 * @public
 */
export function isPrivate(member: IDocSymbol): boolean {
  return (
    member.modifiers.includes(MODIFIER.PRIVATE) || member.name.replace(/^"/, '').startsWith('#')
  );
}

/**
 * @summary Returns the top-level symbol of a symbol: the symbol itself, or the last parent.
 * @param {IDocModel} model The model.
 * @param {IDocSymbol} symbol The symbol.
 * @returns {IDocSymbol} The top-level symbol.
 */
export function topOf(model: IDocModel, symbol: IDocSymbol): IDocSymbol {
  let current = symbol;
  for (let parent = current.parent; parent !== undefined; parent = current.parent) {
    const next = model.symbols[parent];
    if (next === undefined) {
      break;
    }
    current = next;
  }
  return current;
}

/**
 * @summary Returns the anchor of an example file on its page.
 * @param {IExampleFile} file The file.
 * @returns {string} The anchor, for example `examples-packages-core-src-state`.
 * @public
 */
export function exampleFileAnchor(file: IExampleFile): string {
  return `examples-${exampleSlug(file.path.replace(/(?:^|\/)EXAMPLES\.\w+$|\.example\.\w+$/i, ''))}`;
}

/**
 * @summary Returns the anchor of an example on its page.
 * @param {string} id The id of the example.
 * @returns {string} The anchor, for example `example-core-views`.
 * @public
 */
export function exampleAnchor(id: string): string {
  return `example-${exampleSlug(id)}`;
}

/**
 * @summary Makes an id or a path safe for an anchor.
 * @param {string} text The id or the path.
 * @returns {string} The text with `-` in place of every other character than letters, numbers and `_`.
 */
function exampleSlug(text: string): string {
  return text
    .replace(/[^\p{L}\p{N}_]+/gu, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
}
