/**
 * @fileoverview
 * @summary The types of the local server.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { Server } from 'node:http';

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
 * @summary The answer to one request.
 * @internal
 */
export interface IAnswer {
  /** The status. */
  readonly status: number;
  /** The headers. Default: none. */
  readonly headers?: Readonly<Record<string, string | number>>;
  /** The text of the body. Default: none. */
  readonly text?: string;
  /** The path of the file to send as the body. Default: none. */
  readonly file?: string;
}

/**
 * @summary What is at a path.
 * @internal
 */
export interface IEntry {
  /** `true` for a folder. */
  readonly isFolder: boolean;
  /** `true` for a file. */
  readonly isFile: boolean;
  /** The size of the file, in bytes. */
  readonly size: number;
}
