/**
 * @fileoverview
 * @summary The reference server of the runner protocol: WebSocket and HTTP on one address.
 * @description
 * A server that runs code must know who asks. A browser does not stop a page of another site
 * from opening a WebSocket to `127.0.0.1`, so the server checks two headers of each request:
 *
 * ```text
 *   Host     is one of the names of the server     stops DNS rebinding
 *   Origin   is on the list, or is not there       stops the pages of other sites
 *            "null" is never on the list           any site can make a sandboxed frame
 * ```
 *
 * The server also gives the sandbox page for the `web` examples (P-034). The page has a host
 * name of its own, so it has an origin of its own, and that origin is never on the list: a
 * program in the page cannot start a program on the server.
 *
 * ```text
 *   Host: 127.0.0.1:4280           the runner
 *   Host: sandbox.localhost:4280   the sandbox page, and nothing else
 * ```
 *
 * A program with no browser sends no `Origin`. It can use the server when it reaches it, so a
 * server for other computers needs a token.
 *
 * This server is a reference and a tool for authors. It is not hardened for a public network
 * (A-31, R-33).
 * @author MathAid
 */

export { DEFAULT_LIMITS } from './server.const.ts';
export { serveRunner } from './server.ts';
export type { IRunnerOptions, IRunningRunner } from './server.types.ts';
