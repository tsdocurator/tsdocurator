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

import { printInline, type IDocComment } from '@tsdocurator/core/doctree';
import type { IDocModel, IDocSymbol } from '@tsdocurator/core/model';

import { commentParts, resourceKey, type IContentSource } from './i18n.ts';
import { isPrivate, planSite } from './plan.ts';
import { exampleParts, resourceParts } from './resource-i18n.ts';

/**
 * @summary Lists the translatable parts of every comment that the site shows, with their keys and source texts.
 *
 * @description
 * The function plans the pages to know what the site shows, then walks the top-level
 * symbols with a page and their members that are not private, and the modules with a page
 * and a file overview. The text parts of the resources and of the example files come last.
 * A resource with a translation of the whole file for `locale` has no parts. Each key
 * appears once.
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
 * @example
 * Example 3: The parts for the French translators
 * ```ts
 * contentSources(model, 'fr'); // no parts of docs/GUIDE.md when docs/GUIDE.fr.md is there
 * ```
 *
 * @param {IDocModel} model The linked model.
 * @param {string} [locale] The target locale, to leave out the resources that have a translation of the whole file. Default: every resource.
 * @returns {IContentSource[]} The parts, in model order.
 *
 * @public
 */
export function contentSources(model: IDocModel, locale?: string): IContentSource[] {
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
  const addFile = (path: string, parts: readonly string[]): void => {
    for (const text of parts) {
      sources.push({ key: resourceKey(path, text), text });
    }
  };
  for (const { resource } of plan.resources.values()) {
    if (locale === undefined || resource.translations[locale] === undefined) {
      addFile(resource.path, resourceParts(resource));
    }
  }
  for (const file of [...plan.examples.values()].flat()) {
    addFile(file.path, exampleParts(file));
  }
  return sources;
}
