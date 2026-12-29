/**
 * @fileoverview
 * @summary Plans the path of every page, and makes relative URLs between pages.
 * @description
 * Every page of the site has a path in the output folder. This file decides those paths
 * and the anchors of members:
 *
 * ```text
 *   module page   <version>/<locale>/api/<module id>/index.html
 *   symbol page   <version>/<locale>/api/<module id>/<file name>.html
 *   member        anchor on the page of its top-level symbol: ...PriorityQueue.html#peek
 * ```
 *
 * File names are safe on every file system (R-10). The module encodes each character that is not a
 * letter, a digit, `.`, `_`, `$` or `-`. A Windows device name gets a `_` before it. Two names that
 * differ only by case get different files. Links between pages are relative, so the site works from
 * disk and under any base path (R-17).
 *
 * @example
 * The URL from one page to another
 * ```ts
 * relativeUrl('1.0.0/en/api/@fx/lib/index.html', '1.0.0/en/api/@fx/lib/PriorityQueue.html'); // 'PriorityQueue.html'
 * ```
 * @author MathAid
 */

export { anchorFor, fileNameFor, moduleFolder, relativeUrl } from './urls.ts';
