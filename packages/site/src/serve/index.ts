/**
 * @fileoverview
 * @summary A small static file server for a built site, for `tsdocurator serve`.
 * @description
 * {@linkcode serveSite} serves a folder over HTTP on `127.0.0.1` only, so other computers
 * cannot read it. It serves only files inside the folder, adds `index.html` to a folder
 * path, and sets the content type from the extension. It is for local reading, not for
 * production hosting.
 *
 * @example
 * Serve a built site
 * ```ts
 * const server = await serveSite('docs-out', { port: 4173 });
 * console.log(server.url);
 * ```
 * @author MathAid
 */

export { serveSite } from './serve.ts';
export type { IRunningServer, IServeOptions } from './serve.types.ts';
