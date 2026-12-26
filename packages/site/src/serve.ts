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

import { createReadStream, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, resolve, sep } from 'node:path';

/**
 * @summary The content types of the files of a site, by extension.
 * @type {Readonly<Record<string, string>>}
 */
const TYPES: Readonly<Record<string, string>> = {
  /** Pages. */
  '.html': 'text/html; charset=utf-8',
  /** Style sheets. */
  '.css': 'text/css; charset=utf-8',
  /** Scripts. */
  '.js': 'text/javascript; charset=utf-8',
  /** Data. */
  '.json': 'application/json; charset=utf-8',
  /** Vector images. */
  '.svg': 'image/svg+xml',
  /** Images. */
  '.png': 'image/png',
  /** Fonts. */
  '.woff2': 'font/woff2',
};

/**
 * @summary A running server.
 * @public
 */
export interface IRunningServer {
  /** The address of the site, for example `http://127.0.0.1:4173/`. */
  readonly url: string;
  /** The Node.js server. */
  readonly server: Server;
  /** Stops the server. */
  readonly close: () => Promise<void>;
}

/**
 * @summary The options of {@linkcode serveSite}.
 * @public
 */
export interface IServeOptions {
  /** The port. `0` picks a free port. Default: `4173`. */
  readonly port?: number;
}

/**
 * @summary Serves a folder over HTTP on `127.0.0.1`.
 *
 * @description
 * The server answers `GET` and `HEAD` requests. A path that ends with `/`, or that names a
 * folder, gets the `index.html` of that folder. A path outside the folder, or a file that
 * is not there, gets `404`. Port `0` picks a free port.
 *
 * @example
 * Example 1: Serve on a fixed port
 * ```ts
 * await serveSite('docs-out', { port: 4173 });
 * ```
 *
 * @example
 * Example 2: Serve on a free port in a test, then stop
 * ```ts
 * const { url, close } = await serveSite(folder, { port: 0 });
 * await fetch(url);
 * await close();
 * ```
 *
 * @param {string} folder The folder of the site.
 * @param {IServeOptions} [options] The port.
 * @returns {Promise<IRunningServer>} The running server.
 *
 * @public
 */
export async function serveSite(
  folder: string,
  options: IServeOptions = {},
): Promise<IRunningServer> {
  const root = resolve(folder);
  const server = createServer((request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { allow: 'GET, HEAD' }).end();
      return;
    }
    let pathname: string;
    try {
      pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://127.0.0.1').pathname);
    } catch {
      response.writeHead(400).end();
      return;
    }
    let path = resolve(join(root, pathname));
    if (path !== root && !path.startsWith(root + sep)) {
      response.writeHead(404).end();
      return;
    }
    let stats = statSync(path, { throwIfNoEntry: false });
    if (stats?.isDirectory()) {
      path = join(path, 'index.html');
      stats = statSync(path, { throwIfNoEntry: false });
    }
    if (stats === undefined || !stats.isFile()) {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found.\n');
      return;
    }
    response.writeHead(200, {
      'content-type': TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream',
      'content-length': stats.size,
      'cache-control': 'no-cache',
    });
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    createReadStream(path).pipe(response);
  });
  await new Promise<void>((done, fail) => {
    server.once('error', fail);
    server.listen(options.port ?? 4173, '127.0.0.1', () => done());
  });
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}/`,
    server,
    close: () => new Promise<void>((done) => server.close(() => done())),
  };
}
