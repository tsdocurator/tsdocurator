/**
 * @fileoverview
 * @summary Opens a channel to a runner server: WebSocket, or HTTP with server-sent events.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { openHttp, openWebSocket } from './channel.io.ts';
import type { IChannel, IChannelOptions } from './channel.types.ts';

/**
 * @summary Opens a channel to a runner server.
 *
 * @description
 * The function does not try the other transport when one fails: the caller decides.
 *
 * @example
 * Example 1: A WebSocket
 * ```ts
 * const channel = await openChannel('ws://127.0.0.1:4280/', { onMessage: console.log });
 * channel.close();
 * ```
 *
 * @example
 * Example 2: The HTTP transport of the same server
 * ```ts
 * await openChannel('ws://127.0.0.1:4280/', { transport: 'http', onMessage: console.log });
 * ```
 *
 * @param {string} url The address of the server.
 * @param {IChannelOptions} options The transport and what to do with the messages.
 * @returns {Promise<IChannel>} The channel, when it is open.
 *
 * @throws {ChannelError} When the server refuses the channel or does not answer in time.
 *
 * @public
 */
export function openChannel(url: string, options: IChannelOptions): Promise<IChannel> {
  return options.transport === 'http' ? openHttp(url, options) : openWebSocket(url, options);
}
