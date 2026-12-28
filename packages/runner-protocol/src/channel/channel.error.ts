/**
 * @fileoverview
 * @summary The error of the channels.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type { TChannelErrorCode } from './channel.types.ts';

/**
 * @summary A channel to a runner server that did not open.
 *
 * @description
 * {@linkcode openChannel} rejects with it. `code` says what went wrong, so a page can show its own
 * text, and `url` is the address that did not work. A channel that closes later calls `onClose`,
 * and gives no error.
 *
 * @example
 * Example 1: Try the other transport
 * ```ts
 * const channel = await openChannel(url, { ...options, transport: 'websocket' }).catch((error) => {
 *   if (error instanceof ChannelError && error.code === 'refused') return openChannel(url, { ...options, transport: 'http' });
 *   throw error;
 * });
 * ```
 *
 * @example
 * Example 2: The original error of the network
 * ```ts
 * if (error instanceof ChannelError) console.error(error.message, error.cause);
 * ```
 *
 * @public
 */
export class ChannelError extends Error {
  /** The name of the class: `ChannelError`. */
  override readonly name = 'ChannelError';

  /** What went wrong. */
  readonly code: TChannelErrorCode;

  /** The address of the server. */
  readonly url: string;

  /**
   * @summary Makes the error.
   * @param {TChannelErrorCode} code What went wrong.
   * @param {string} url The address of the server.
   * @param {string} message What happened, with the address.
   * @param {ErrorOptions} [options] The original error, as `cause`.
   */
  constructor(code: TChannelErrorCode, url: string, message: string, options?: ErrorOptions) {
    super(message, options);
    this.code = code;
    this.url = url;
  }
}
