/**
 * @fileoverview
 * @summary The constants of the sections of the releases.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

/**
 * @summary The HTML that GitHub adds to notes: the comment of generated notes, and the images of its editor.
 * @type {RegExp}
 */
export const GITHUB_HTML = /<!--[\s\S]*?-->|<img\b[^>]*>/gi;

/**
 * @summary A heading tag of the rendered notes, with its slash and its level.
 * @type {RegExp}
 */
export const HEADING = /<(\/?)h([4-6])(?=[ >])/g;
