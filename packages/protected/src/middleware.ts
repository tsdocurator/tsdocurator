/**
 * @fileoverview
 * @summary The middleware that gives the protected files of a docs site only to a reader with a valid token.
 * @description
 * The middleware checks each request in this order. No answer tells a reader without a token
 * whether a file exists.
 *
 * ```text
 *   request
 *     |-- OPTIONS ----------------------> 204, with the CORS headers for a known origin
 *     |-- not GET or HEAD --------------> 405
 *     |-- no token, or verify refuses --> 401
 *     |-- allow refuses ----------------> 403
 *     |-- not a file of the folder -----> 404
 *     |-- the reader has this version --> 304
 *     +-- else -------------------------> 200, and no shared cache keeps the file
 * ```
 * @author MathAid
 */

import { createReadStream, realpathSync, statSync, type Stats } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

/**
 * @summary The content types of the files of a site, by extension.
 * @type {Readonly<Record<string, string>>}
 */
const TYPES: Readonly<Record<string, string>> = {
  /** Pages. */
  '.html': 'text/html; charset=utf-8',
  /** Data files, which are scripts. */
  '.js': 'text/javascript; charset=utf-8',
  /** Records. */
  '.json': 'application/json; charset=utf-8',
  /** Text files that a document links to. */
  '.txt': 'text/plain; charset=utf-8',
  /** Vector images. */
  '.svg': 'image/svg+xml',
  /** Images. */
  '.png': 'image/png',
  /** Images. */
  '.jpg': 'image/jpeg',
  /** Images. */
  '.jpeg': 'image/jpeg',
  /** Images. */
  '.gif': 'image/gif',
  /** Images. */
  '.webp': 'image/webp',
  /** Images. */
  '.avif': 'image/avif',
  /** Videos. */
  '.mp4': 'video/mp4',
  /** Videos. */
  '.webm': 'video/webm',
  /** Documents. */
  '.pdf': 'application/pdf',
};

/**
 * @summary The options of {@linkcode protectedContent}.
 * @template TReader The type of a reader.
 * @public
 */
export interface IProtectedContentOptions<TReader> {
  /** The protected folder that `tsdocurator build` wrote, for example `docs-out-protected`. */
  readonly folder: string;
  /**
   * Checks the token of a request, and returns its reader. `null` or `undefined` refuses the
   * token. An error refuses it too, so a library that throws for an old token works as it is.
   */
  readonly verify: (
    token: string,
    request: IncomingMessage,
  ) => TReader | null | undefined | Promise<TReader | null | undefined>;
  /** Tells if a reader can have a file, by its path in the folder, such as `1.0.0/en/index.html`. Default: every reader can have every file. */
  readonly allow?: (reader: TReader, path: string) => boolean | Promise<boolean>;
  /** The origins of the docs sites that can read the answers, such as `https://docs.example.com`. Default: none, for a server on the origin of the site. */
  readonly origins?: readonly string[];
  /** The start of the paths of the server, such as `/protected/`. Default: `/`. Express removes it from `request.url` for `app.use(path, ...)`, so do not set it there. */
  readonly prefix?: string;
  /** Gets each error of `verify` and `allow`, for the log of the server. Default: nothing. */
  readonly onError?: (error: unknown) => void;
}

/**
 * @summary A request handler for `http.createServer`, Express or Connect. It answers each request.
 * @public
 */
export type TProtectedContentHandler = (
  request: IncomingMessage,
  response: ServerResponse,
) => Promise<void>;

/**
 * @summary Returns the path of a request in the folder.
 * @param {string | undefined} url The URL of the request.
 * @param {string} prefix The start of the paths of the server, with a `/` at its end.
 * @returns {string | undefined} The path, or `undefined` for a path that no site has: another prefix, a hidden file, or a step out of the folder.
 */
function pathOf(url: string | undefined, prefix: string): string | undefined {
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(url ?? '/', 'http://localhost').pathname);
  } catch {
    return undefined;
  }
  if (!pathname.startsWith(prefix)) {
    return undefined;
  }
  const path = pathname.slice(prefix.length);
  // No control character, no `\`, no drive, and no part that starts with a dot.
  // eslint-disable-next-line no-control-regex
  return /[\u0000-\u001f\\:]|(?:^|\/)(?:\.|\/|$)/.test(path) ? undefined : path;
}

/**
 * @summary Finds a file of the folder.
 * @param {string} root The absolute path of the folder.
 * @param {string | undefined} path The path in the folder.
 * @returns {{ file: string, stats: Stats } | undefined} The file, or `undefined` when the folder does not have it, or when a link leads out of the folder.
 */
function fileOf(
  root: string,
  path: string | undefined,
):
  | Readonly<{
      /** The absolute path. */
      file: string;
      /** The size and the date. */
      stats: Stats;
    }>
  | undefined {
  if (path === undefined) {
    return undefined;
  }
  try {
    const file = realpathSync(join(root, path));
    const stats = statSync(file);
    return file.startsWith(realpathSync(root) + sep) && stats.isFile()
      ? { file, stats }
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * @summary Makes a request handler that gives the protected files of a docs site only to a reader with a valid token.
 *
 * @description
 * The handler works with `http.createServer`, Express and Connect. It answers every request
 * that it gets, so in Express it needs a path of its own.
 *
 * The owner gives `verify`, which checks a token as the identity server asks. The handler never
 * writes a token to a log or to an answer. Its answers say `Cache-Control: private, no-cache`,
 * so no shared cache keeps a protected page, and the browser asks again each time.
 *
 * @example
 * Example 1: A server of its own
 * ```ts
 * createServer(
 *   protectedContent({
 *     folder: 'docs-out-protected',
 *     origins: ['https://docs.example.com'],
 *     verify: async (token) => (await jwtVerify(token, keys, { audience: 'docs' })).payload,
 *   }),
 * ).listen(4290);
 * ```
 *
 * @example
 * Example 2: A path of an Express application, with a check for each file
 * ```ts
 * app.use(
 *   '/protected',
 *   protectedContent({
 *     folder: 'docs-out-protected',
 *     verify: (token) => sessions.get(token),
 *     allow: (reader, path) => reader.isStaff || !path.includes('/internal/'),
 *   }),
 * );
 * ```
 *
 * @template TReader The type of a reader: what `verify` returns and `allow` gets.
 * @param {IProtectedContentOptions<TReader>} options The folder, the checks and the origins.
 * @returns {TProtectedContentHandler} The handler.
 *
 * @throws {RangeError} When an origin is not an origin, such as an address with a path or `*`.
 *
 * @public
 */
export function protectedContent<TReader>(
  options: IProtectedContentOptions<TReader>,
): TProtectedContentHandler {
  const root = resolve(options.folder);
  const origins = new Set(options.origins ?? []);
  for (const origin of origins) {
    if (!URL.canParse(origin) || new URL(origin).origin !== origin) {
      throw new RangeError(
        `"${origin}" is not an origin. Use a form such as "https://docs.example.com", with no path.`,
      );
    }
  }
  const named = options.prefix ?? '/';
  const prefix = `/${named.replace(/^\/+|\/+$/g, '')}/`.replace('//', '/');
  const report = (error: unknown): void => options.onError?.(error);

  return async (request, response) => {
    const { origin } = request.headers;
    const isKnown = origin !== undefined && origins.has(origin);
    response.setHeader('vary', 'Origin, Authorization');
    response.setHeader('x-content-type-options', 'nosniff');
    response.setHeader('cache-control', 'private, no-cache');
    if (isKnown) {
      response.setHeader('access-control-allow-origin', origin);
    }
    const refuse = (status: number, text: string): void => {
      response
        .writeHead(status, { 'content-type': 'text/plain; charset=utf-8' })
        .end(request.method === 'HEAD' ? undefined : `${text}\n`);
    };

    if (request.method === 'OPTIONS') {
      if (isKnown) {
        response.setHeader('access-control-allow-methods', 'GET, HEAD');
        response.setHeader('access-control-allow-headers', 'authorization');
        response.setHeader('access-control-max-age', '600');
      }
      response.writeHead(204).end();
      return;
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.setHeader('allow', 'GET, HEAD, OPTIONS');
      refuse(405, 'Method not allowed.');
      return;
    }

    const token = /^Bearer +([\w.~+/-]+=*)$/i.exec(request.headers.authorization ?? '')?.[1];
    let reader: TReader | null | undefined;
    try {
      reader = token === undefined ? undefined : await options.verify(token, request);
    } catch (error) {
      report(error);
    }
    if (reader === null || reader === undefined) {
      response.setHeader(
        'www-authenticate',
        token === undefined ? 'Bearer' : 'Bearer error="invalid_token"',
      );
      refuse(401, 'Sign in to read this file.');
      return;
    }

    const path = pathOf(request.url, prefix);
    if (path !== undefined && options.allow !== undefined) {
      let isAllowed = false;
      try {
        isAllowed = await options.allow(reader, path);
      } catch (error) {
        report(error);
      }
      if (!isAllowed) {
        refuse(403, 'Your account cannot read this file.');
        return;
      }
    }

    const found = fileOf(root, path);
    if (found === undefined) {
      refuse(404, 'Not found.');
      return;
    }
    const { file, stats } = found;
    const tag = `W/"${stats.size.toString(16)}-${Math.floor(stats.mtimeMs).toString(16)}"`;
    response.setHeader('etag', tag);
    if (request.headers['if-none-match']?.split(/\s*,\s*/).includes(tag) === true) {
      response.writeHead(304).end();
      return;
    }
    response.writeHead(200, {
      'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'content-length': stats.size,
    });
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    createReadStream(file)
      .on('error', (error) => {
        report(error);
        response.destroy();
      })
      .pipe(response);
  };
}
