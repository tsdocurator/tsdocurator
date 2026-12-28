/**
 * @fileoverview
 * @summary The types of the handler of protected files.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IncomingMessage, ServerResponse } from 'node:http';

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
