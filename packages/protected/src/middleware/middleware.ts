/**
 * @fileoverview
 * @summary The middleware that gives the protected files of a docs site only to a reader with a valid token.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { extname, resolve } from 'node:path';

import { CONTENT_TYPES } from './middleware.const.ts';
import { fileOf, sendFile } from './middleware.io.ts';
import type { IProtectedContentOptions, TProtectedContentHandler } from './middleware.types.ts';
import { pathOf } from './middleware.utils.ts';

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
      'content-type': CONTENT_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'content-length': stats.size,
    });
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    sendFile(file, response, report);
  };
}
