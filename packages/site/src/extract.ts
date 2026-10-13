/**
 * @fileoverview
 * @summary Lists the translatable parts of a site for `altjsdoc i18n extract`: every part of the doc comments that the pages show.
 * @description
 * The parts and their keys (P-019, A-29):
 *
 * ```text
 *   sym:<ref>#summary, #description, #param:<name>, #returns, ...   a symbol or member
 *   sym:<ref>(<n>)#summary, ...                                      the comment of overload n
 *   mod:<module id>#summary, #description                            the file overview of a module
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

import { printInline, type IDocComment } from '@altjsdoc/core/doctree';
import type { IDocModel, IDocSymbol } from '@altjsdoc/core/model';

import { commentParts, type IContentSource } from './i18n.ts';
import { isPrivate, planSite } from './plan.ts';

/**
 * @summary Lists the translatable parts of every comment that the site shows, with their keys and source texts.
 *
 * @description
 * The function plans the pages to know what the site shows, then walks the top-level
 * symbols with a page and their members that are not private, and the modules with a page
 * and a file overview. Each key appears once.
 *
 * @example
 * Example 1: Count the parts
 * ```ts
 * contentSources(model).length;
 * ```
 *
 * @example
 * Example 2: The keys of one class
 * ```ts
 * contentSources(model).filter((part) => part.key.startsWith('sym:@fx/lib:Queue'));
 * ```
 *
 * @param {IDocModel} model The linked model.
 * @returns {IContentSource[]} The parts, in model order.
 *
 * @public
 */
export function contentSources(model: IDocModel): IContentSource[] {
  const plan = planSite(model, { version: 'v', locale: 'l' });
  const sources: IContentSource[] = [];
  const seen = new Set<string>();
  const addComment = (comment: IDocComment | undefined, base: string): void => {
    if (comment === undefined || seen.has(base)) {
      return;
    }
    seen.add(base);
    for (const part of commentParts(comment)) {
      sources.push({ key: `${base}${part.suffix}`, text: printInline(part.nodes) });
    }
  };
  const visit = (symbol: IDocSymbol): void => {
    if (isPrivate(symbol) || plan.pathOf({ ref: symbol.id }) === undefined) {
      return;
    }
    const base = `sym:${symbol.inheritedFrom ?? symbol.id}`;
    addComment(symbol.doc, base);
    symbol.signatures?.forEach((signature, index) =>
      addComment(signature.doc, `${base}(${index})`),
    );
    for (const ref of symbol.members ?? []) {
      const member = model.symbols[ref];
      if (member !== undefined) {
        visit(member);
      }
    }
  };
  for (const [id, page] of plan.modules) {
    addComment(page.record?.doc, `mod:${id}`);
  }
  for (const page of plan.symbols.values()) {
    visit(page.symbol);
  }
  return sources;
}
