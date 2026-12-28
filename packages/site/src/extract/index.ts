/**
 * @fileoverview
 * @summary Lists the translatable parts of a site for `tsdocurator i18n extract`: every part of the doc comments, the resources and the examples that the pages show.
 * @description
 * The parts and their keys (P-019, A-29):
 *
 * ```text
 *   sym:<ref>#summary, #description, #param:<name>, #returns, ...   a symbol or member
 *   sym:<ref>(<n>)#summary, ...                                      the comment of overload n
 *   mod:<module id>#summary, #description                            the file overview of a module
 *   res:<path>#<hash of the text>                                    a text part of a resource or an example file
 * ```
 *
 * An inherited comment has the keys of the symbol it comes from, so it is translated once.
 * Private members are not on the pages, so their comments are not in the catalog.
 *
 * @example
 * List the parts of a model
 * ```ts
 * const parts = contentSources(model);
 * ```
 * @author MathAid
 */

export { contentSources } from './extract.ts';
