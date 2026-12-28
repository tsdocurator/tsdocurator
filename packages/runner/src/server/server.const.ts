/**
 * @fileoverview
 * @summary The constants of the server.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

import type { ILimits } from '@tsdocurator/runner-protocol';

/**
 * @summary The time that a new client has for `initialize`, in milliseconds.
 * @type {number}
 */
export const INITIALIZE_MS = 10_000;

/**
 * @summary The time between two signs of life on an open channel, in milliseconds.
 * @type {number}
 */
export const ALIVE_MS = 25_000;

/**
 * @summary The names of this computer. A browser cannot give them to another computer.
 * @type {readonly string[]}
 */
export const LOOPBACK: readonly string[] = Object.freeze(['127.0.0.1', 'localhost', '[::1]']);

/**
 * @summary The host name of the sandbox page on a server for this computer. Browsers send every name under `localhost` to this computer, and such a name shares no cookies with `localhost` or `127.0.0.1`.
 * @type {string}
 */
export const SANDBOX_HOST = 'sandbox.localhost';

/**
 * @summary The limits of a server when the options have none.
 * @type {ILimits}
 * @public
 */
export const DEFAULT_LIMITS: ILimits = Object.freeze({
  /** Enough for an example that waits for timers. */
  timeoutMs: 10_000,
  /** More than a page can show well. */
  outputBytes: 256 * 1024,
  /** Far more than an example. */
  sourceBytes: 256 * 1024,
  /** A reader looks at one or two examples. */
  runs: 2,
});
