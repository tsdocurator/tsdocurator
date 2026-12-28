/**
 * @fileoverview
 * @summary A small static file server for a built site, for `tsdocurator serve`.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { extname, join, resolve, sep } from 'node:path';

import { TYPES } from './serve.const.ts';
import { entryAt, startServer } from './serve.io.ts';
import type { IAnswer, IRunningServer, IServeOptions } from './serve.types.ts';

/**
 * @summary Makes the answer to a request.
 * @param {string} root The absolute path of the folder of the site.
 * @param {string} method The method of the request.
 * @param {string} url The address of the request, from the first `/`.
 * @returns {IAnswer} The answer.
 */
function answerTo(root: string, method: string, url: string): IAnswer {
  if (method !== 'GET' && method !== 'HEAD') {
    return { status: 405, headers: { allow: 'GET, HEAD' } };
  }
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(url, 'http://127.0.0.1').pathname);
  } catch {
    return { status: 400 };
  }
  let path = resolve(join(root, pathname));
  if (path !== root && !path.startsWith(root + sep)) {
    return { status: 404 };
  }
  let entry = entryAt(path);
  if (entry?.isFolder === true) {
    path = join(path, 'index.html');
    entry = entryAt(path);
  }
  if (entry?.isFile !== true) {
    return {
      status: 404,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
      text: 'Not found.\n',
    };
  }
  return {
    status: 200,
    headers: {
      'content-type': TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream',
      'content-length': entry.size,
      'cache-control': 'no-cache',
    },
    ...(method === 'HEAD' ? {} : { file: path }),
  };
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
  return startServer((method, url) => answerTo(root, method, url), options.port ?? 4173);
}
