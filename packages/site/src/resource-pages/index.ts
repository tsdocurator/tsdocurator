/**
 * @fileoverview
 * @summary Writes the resource pages of the site: one page for each Markdown document, and the list of all of them (milestone M8).
 * @description
 * A resource page has the anatomy of the other pages: the sidebar lists the resources by
 * folder, the main column shows the document, and the rail shows its headings. The layout
 * adds to the document by its type:
 *
 * | Type                                   | Adds                                                    |
 * | -------------------------------------- | ------------------------------------------------------- |
 * | `architecture`, `conventions`, `guide` | numbers on the sections, unless the headings have them  |
 * | `plan`, `milestones`                   | a table of the status of each section                   |
 * | `roadmap`                              | the status table, and a timeline of the sections        |
 * | `tutorial`                             | numbered steps, and the list of the steps               |
 * | `changelog`                            | the list of the versions                                |
 * | `document`                             | nothing                                                 |
 *
 * In a target locale, the page shows the translation of the whole file, or the document with
 * the translations of its text parts from the catalog (`resource-i18n.ts`). A section has the
 * same id in every locale. The status of a section comes from the source text.
 *
 * Links in a document go to the pages of the site: another resource to its page, an image
 * to its copy, a source file to the page of its module, and a `{@link}` tag to the page of
 * the symbol.
 *
 * @example
 * Write the pages of a site
 * ```ts
 * for (const page of site.plan.resources.values()) files.set(page.path, resourcePage(site, page));
 * ```
 * @author MathAid
 */

export {
  documentHtml,
  documentToc,
  referenceUrl,
  renderResource,
  resourceIndexPage,
  resourcePage,
} from './resource-pages.ts';
