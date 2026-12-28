/**
 * @fileoverview
 * @summary The small parts that each template uses: icons, links and comments.
 * @description
 * ```text
 *   ISiteContext + a path in the site --> a relative address, or the options for a comment
 * ```
 *
 * Each page asks this module for its links, so all the pages follow the same rules: a link into a
 * page that the site does not have becomes text.
 * @author MathAid
 */

export { EXPORT_GROUPS } from './page-context.const.ts';
export {
  docFileOf,
  docOf,
  groupKindOf,
  heritageLinkHtml,
  hrefOf,
  icon,
  localePath,
  localHrefOf,
  moduleKindOf,
  navFileOf,
  renderContext,
} from './page-context.ts';
