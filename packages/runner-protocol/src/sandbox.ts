/**
 * @fileoverview
 * @summary The sandbox page: the document that runs the `web` examples of a site on an origin of its own (P-034).
 * @description
 * A `web` example needs a real origin for `localStorage`, IndexedDB, files, Web Locks and
 * `history.pushState`. The origin of the docs is not safe for that, so the program runs in a
 * page of another origin:
 *
 * ```text
 *   https://docs.example.com                https://docs-sandbox.example.net
 *   +---------------------------+           +------------------------------+
 *   | page of the docs          |  frame    | sandbox page                 |
 *   |   Run --> code  ----------+---------> |   empties the storage        |
 *   |   output  <---------------+---------- |   runs the program           |
 *   +---------------------------+           +------------------------------+
 * ```
 *
 * The page is one HTML file with its scripts in it, so any host can give it: `tsdocurator build`
 * writes it, the reference server gives it, and your own server can give it too.
 *
 * @example
 * Give the page from your own server
 * ```ts
 * import { sandboxPage } from '@tsdocurator/runner-protocol';
 *
 * response.setHeader('content-security-policy', 'frame-ancestors https://docs.example.com');
 * response.end(sandboxPage('https://docs-sandbox.example.net/'));
 * ```
 * @author MathAid
 */

import { readFileSync } from 'node:fs';

/**
 * @summary The scripts of a sandboxed frame, in the order in which they load.
 * @type {readonly string[]}
 */
const NAMES: readonly string[] = ['console-format.js', 'playground-frame.js'];

/**
 * @summary Returns the scripts of a sandboxed frame.
 * @description
 * The docs site has them as files, for a frame with an opaque origin. The sandbox page has
 * them in its HTML.
 *
 * @example
 * Example 1: The names, in the order in which they load
 * ```ts
 * [...sandboxScripts().keys()]; // ['console-format.js', 'playground-frame.js']
 * ```
 *
 * @example
 * Example 2: Add them to the files of a site
 * ```ts
 * for (const [name, text] of sandboxScripts()) files.set(`assets/js/${name}`, text);
 * ```
 *
 * @returns {ReadonlyMap<string, string>} The text of each script, by file name.
 *
 * @public
 */
export function sandboxScripts(): ReadonlyMap<string, string> {
  return new Map(
    NAMES.map((name) => [
      name,
      readFileSync(new URL(`../assets/${name}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n'),
    ]),
  );
}

/**
 * @summary Makes the sandbox page for an address.
 * @description
 * The page runs a program only on the origin of the address, and only in a frame of a page on
 * another origin. So a copy on the wrong host runs nothing. The path of the address has no
 * effect.
 *
 * @example
 * Example 1: The page of a static host
 * ```ts
 * writeFileSync('index.html', sandboxPage('https://docs-sandbox.example.net/'));
 * ```
 *
 * @example
 * Example 2: The page of a server on this computer
 * ```ts
 * sandboxPage('http://sandbox.localhost:4280/');
 * ```
 *
 * @param {string} address The address of the page: `https:`, or `http:` on this computer.
 * @returns {string} The HTML.
 *
 * @throws {TypeError} When the address is not a web address.
 *
 * @public
 */
export function sandboxPage(address: string): string {
  const { origin, protocol } = new URL(address);
  if (!/^https?:$/.test(protocol)) {
    throw new TypeError(`"${address}" is not a web address, such as https://sandbox.example.com/.`);
  }
  // A host name can have these two characters, and no other one that HTML reads.
  const home = origin.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const scripts = [...sandboxScripts().values()].map((text) => `<script>\n${text}</script>`);
  // Nothing after the body: a space there would be a text node of the body, and the frame shows
  // a body that has content.
  return `<!doctype html>
<html lang="en" data-origin="${home}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="robots" content="noindex">
<title>tsdocurator sandbox</title>
${scripts.join('\n')}
</head>
<body></body></html>`;
}
