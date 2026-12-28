/**
 * @fileoverview
 * @summary Escapes text for HTML, so no text of the model can add markup to a page (R-21).
 * @description
 * Every text that comes from the model (names, doc comments, types, messages) goes
 * through {@linkcode escapeHtml} or {@linkcode escapeAttribute} before it reaches a page.
 * Templates join the escaped parts with markup that they write themselves.
 *
 * @example
 * Write a name into a heading
 * ```ts
 * `<h1>${escapeHtml(symbol.name)}</h1>`;
 * ```
 * @author MathAid
 */

export { currentAttribute, escapeAttribute, escapeHtml, escapeUrl, scriptJson } from './html.ts';
