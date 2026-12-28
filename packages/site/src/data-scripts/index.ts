/**
 * @fileoverview
 * @summary The scripts that hold the data of the pages.
 * @description
 * ```text
 *   data/nav/<package>.js    the tree of the modules and the symbols
 *   data/cards/<locale>.js   the text of the card that a link shows
 *   data/i18n/<locale>.js    the messages that the scripts use
 * ```
 *
 * The data is in scripts and not in JSON files, because a page that opens from the disk can load a
 * script. Each script escapes `<`, so a label cannot close a script element.
 *
 * The module is internal: `generateSite` is the public function.
 * @author MathAid
 */

export {
  cardsScript,
  dataScript,
  messageKeys,
  messagesScript,
  navNodes,
  navScript,
} from './data-scripts.ts';
export { RUNTIME_MESSAGES } from './data-scripts.const.ts';
