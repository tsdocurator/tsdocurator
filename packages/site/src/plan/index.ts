/**
 * @fileoverview
 * @summary Decides which pages the site has, where each page goes, and how a reference becomes a URL.
 * @description
 * {@linkcode planSite} reads the linked model once and makes a {@linkcode ISitePlan}:
 *
 * ```text
 *   documented project --> its module pages: every entry point, every barrel that it reaches, and every
 *                          module that holds a symbol page. A project with no entry points: every file
 *                          that exports something or has a file overview
 *   top-level symbol   --> a symbol page in the folder of its page module, if the module is public
 *                          (or the project is not a library)
 *   member             --> an anchor on the page of its top-level symbol, if it is not private
 *   type with uses     --> a "Use" page: <module folder>/~use/<file name>.html
 *   whole site         --> tree.html, deprecated.html, index-all.html
 *   resource           --> resources/<path>.html, and resources.html, the list of all (M8)
 *   asset              --> <version>/assets/<path>: one copy for every locale
 * ```
 *
 * A symbol of an internal module of a library has no page, so links to it are plain text.
 *
 * @example
 * Find the URL of a member
 * ```ts
 * const plan = planSite(model, { version: '1.0.0', locale: 'en' });
 * plan.pathOf({ ref: '@fx/lib:PriorityQueue#peek' }); // '1.0.0/en/api/@fx/lib/PriorityQueue.html#peek'
 * ```
 * @author MathAid
 */

export { exampleAnchor, exampleFileAnchor, isPrivate } from './plan.utils.ts';
export { planSite } from './plan.ts';
export type {
  IModuleExport,
  IModulePage,
  IPlanOptions,
  IResourcePage,
  ISitePlan,
  ISymbolPage,
  ITranslatedFile,
} from './plan.types.ts';
