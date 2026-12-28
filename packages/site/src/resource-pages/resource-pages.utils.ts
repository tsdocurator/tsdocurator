/**
 * @fileoverview
 * @summary The helpers of the pages of the resources.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import type { IMarkdownHeading, IRenderedMarkdown } from '@tsdocurator/resources';

import type { IResourcePage } from '../plan/plan.types.ts';
import type { ISiteContext } from '../site.types.ts';

/**
 * @summary Removes the tags from HTML and decodes the common entities.
 * @param {string} html The HTML.
 * @returns {string} The text.
 */
export function textOf(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

/**
 * @summary Splits rendered HTML into its `<h2>` sections: the id of each heading and the HTML up to the next one.
 * @param {string} html The HTML.
 * @returns {Array<[id: string, html: string]>} The sections, in order.
 */
export function sectionsOf(html: string): Array<[id: string, html: string]> {
  const parts = html.split(/(?=<h2 id=")/);
  return parts
    .filter((part) => part.startsWith('<h2 id="'))
    .map((part) => [/^<h2 id="([^"]*)"/.exec(part)?.[1] ?? '', part]);
}

/**
 * @summary Returns the language of a heading, when it is not the language of the page.
 * @param {ISiteContext} site The site.
 * @param {IRenderedMarkdown} out The rendered document.
 * @param {IMarkdownHeading} heading The heading.
 * @returns {string | undefined} The source language for a heading with no translation.
 */
export function headingLang(
  site: ISiteContext,
  out: IRenderedMarkdown,
  heading: IMarkdownHeading,
): string | undefined {
  // A document with no translation at all has no marks on its headings.
  return heading.untranslated === true || isFallback(out) ? site.i18n.source : undefined;
}

/**
 * @summary Tells if a whole document is in the source language, on a page in another language.
 * @param {IRenderedMarkdown} out The rendered document.
 * @returns {boolean} `true` when it has text, and no part of it has a translation.
 */
export function isFallback(out: IRenderedMarkdown): boolean {
  return out.parts !== undefined && out.parts.translated === 0 && out.parts.untranslated > 0;
}

/**
 * @summary Groups the resources by folder, in path order, for the sidebar and the list page.
 * @param {ISiteContext} site The site.
 * @returns {Map<string, IResourcePage[]>} The pages, by folder; the root folder is `''`.
 */
export function byFolder(site: ISiteContext): Map<string, IResourcePage[]> {
  const groups = new Map<string, IResourcePage[]>();
  for (const page of site.plan.resources.values()) {
    const slash = page.resource.path.lastIndexOf('/');
    const folder = slash < 0 ? '' : page.resource.path.slice(0, slash);
    groups.set(folder, [...(groups.get(folder) ?? []), page]);
  }
  return new Map([...groups].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}
