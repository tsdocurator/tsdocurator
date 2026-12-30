/**
 * @fileoverview
 * @summary The constants of the versions of a site.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

/**
 * @summary The alias of the newest release, and the folder of its redirects.
 * @type {string}
 * @public
 */
export const LATEST = 'latest';

/**
 * @summary The file of the record in a version folder.
 * @type {string}
 */
export const RECORD = 'data/version.json';

/**
 * @summary The parts of a version: its numbers, its prerelease and its build.
 * @type {RegExp}
 */
export const VERSION = /^v?(\d+(?:\.\d+)*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/**
 * @summary The names in the output folder that are not versions: the redirects and the files of the root.
 * @type {RegExp}
 */
export const RESERVED = /^(?:latest|index\.html|(?:versions|releases)\..*)$/i;

/**
 * @summary The script of a page that sends the browser to another page.
 * @description
 * It reads the address from the link before it. So all these pages have the same script, and a server
 * with a strict security policy names it with one hash. The script keeps the section of the address,
 * but not when the target is another page than the reader wanted (`?was=`).
 * @type {string}
 */
export const REDIRECT_SCRIPT =
  "var a=document.querySelector('a');location.replace(a.search?a.href:a.href+location.hash)";

/**
 * @summary The style of a page that sends the browser to another page.
 * @description
 * A browser shows such a page while it gets the next one. So the page stays empty, in the color scheme
 * of the device. Its links show after 5 seconds, for a browser that did not go to the next page.
 * @type {string}
 */
export const REDIRECT_STYLE =
  ':root{color-scheme:light dark}body{margin:2rem;font:1rem/1.5 system-ui,sans-serif;animation:tdc-wait 0s 5s both}@keyframes tdc-wait{from{visibility:hidden}}';

/**
 * @summary The kinds of a version, by name.
 * @description
 * The type {@linkcode TVersionKind} is a value of this list.
 *
 * @example
 * Find the versions with a stable number
 * ```ts
 * record.versions.filter(({ kind }) => kind === VERSION_KIND.RELEASE);
 * ```
 * @public
 */
export const VERSION_KIND = Object.freeze({
  /** A version with a stable number. */
  RELEASE: 'release',
  /** A version with a prerelease part, such as `2.0.0-beta.1`. */
  PRERELEASE: 'prerelease',
  /** A name that moves to a newer build, such as `next`. */
  CHANNEL: 'channel',
} as const);
