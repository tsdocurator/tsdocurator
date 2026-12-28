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

export { sandboxPage } from './sandbox.ts';
export { sandboxScripts } from './sandbox.io.ts';
