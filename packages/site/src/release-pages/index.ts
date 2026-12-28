/**
 * @fileoverview
 * @summary The page of the releases: each past release with its date, its state on npm, and its notes.
 * @description
 * ```text
 *   releases.html             in the source language of the newest version
 *   releases.<locale>.html    the same page in each language of the site
 * ```
 *
 * The notes and the messages come from GitHub and npm, not from the repository. So their HTML
 * is text (R-21), and only web addresses stay links. An image is its alternative text, so a
 * page of the docs sends no request to an address that a release note names.
 *
 * @example
 * The notes of a release, under a heading of level 2
 * ```ts
 * notesHtml('## Fixes\n\n- The queue ends.', {}); // '<h3 class="tdc-md">Fixes</h3><ul ...'
 * ```
 * @author MathAid
 */

export { notesHtml, releaseSections } from './release-pages.ts';
export type { IReleasesContext } from './release-pages.types.ts';
