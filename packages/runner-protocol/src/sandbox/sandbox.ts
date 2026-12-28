/**
 * @fileoverview
 * @summary The sandbox page: the document that runs the `web` examples of a site on an origin of its own (P-034).
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { sandboxScripts } from './sandbox.io.ts';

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
