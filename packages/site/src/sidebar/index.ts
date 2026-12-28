/**
 * @fileoverview
 * @summary The left panel of a page: the modules and the symbols.
 * @description
 * ```text
 *   +-----------------+
 *   | Packages      v |   each section opens and closes
 *   | Modules       v |   the tree of the modules, with a menu for a deep tree
 *   | Classes         |   the symbols of the open module, in alphabetical order
 *   +-----------------+
 * ```
 *
 * The module is internal: `generateSite` is the public function.
 * @author MathAid
 */

export { barRegion, moduleIcon, sidebarHtml } from './sidebar.ts';
