/**
 * @fileoverview
 * @summary The types of the server.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { ILimits } from '@tsdocurator/runner-protocol';

/**
 * @summary The options of {@linkcode serveRunner}.
 * @public
 */
export interface IRunnerOptions {
  /** The port. `0` picks a free port. Default: 4280. */
  readonly port?: number;
  /** The address to listen on. Default: `127.0.0.1`, for this computer only. */
  readonly host?: string;
  /** The folder of the documented workspace. Its packages come from their source. */
  readonly workspace?: string;
  /** The `package.json` files of the environments. */
  readonly environments?: readonly string[];
  /** The folder for installed environments. Default: `~/.cache/tsdocurator-runner`. */
  readonly cache?: string;
  /** The origins of the sites that can use the server, for example `https://docs.example.com`. The sites of this computer can use a server that listens on this computer only. */
  readonly origins?: readonly string[];
  /** More names of the server in the `Host` header, for example `run.example.com`. */
  readonly hosts?: readonly string[];
  /** The public address of the sandbox page, for example `https://docs-sandbox.example.net/`. Its host name must lead to this server and have no other use. Default: `http://sandbox.localhost:<port>/` on a server for this computer, and none on others. */
  readonly sandbox?: string;
  /** The token that each client must send. */
  readonly token?: string;
  /** The limits of each client. */
  readonly limits?: Partial<ILimits>;
  /** The number of runs at the same time for the whole server. Default: 8. */
  readonly maxRuns?: number;
  /** The number of clients at the same time. Default: 64. */
  readonly maxClients?: number;
  /** The largest heap of a program, in megabytes. Default: 256. */
  readonly memoryMb?: number;
}

/**
 * @summary A running server.
 * @public
 */
export interface IRunningRunner {
  /** The WebSocket address, for example `ws://127.0.0.1:4280/`. */
  readonly url: string;
  /** The address of the sandbox page, for `playground.sandbox` in the config of the docs. */
  readonly sandbox?: string;
  /** Ends every run and stops the server. */
  readonly close: () => Promise<void>;
}
