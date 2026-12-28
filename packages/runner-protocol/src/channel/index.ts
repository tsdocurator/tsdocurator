/**
 * @fileoverview
 * @summary Opens a channel to a runner server: WebSocket, or HTTP with server-sent events.
 * @description
 * A channel carries the text of JSON-RPC messages in both directions, in order. The rules of
 * the protocol are the same on both transports.
 *
 * ```text
 *   WebSocket   ws://host/path      one message in each text frame
 *
 *   HTTP        GET  http://host/path            the stream of the server (text/event-stream)
 *                 event: session
 *                 data: {"post":"/path?session=<id>"}     the first event
 *                 data: {"jsonrpc":"2.0", ...}            then one message in each event
 *               POST http://host/path?session=<id>        one message in each body --> 202
 * ```
 *
 * When the channel closes, the server ends the runs of the client. A client that connects
 * again starts with `initialize`.
 *
 * @example
 * Send one message
 * ```ts
 * const channel = await openChannel('ws://127.0.0.1:4280/', {
 *   onMessage: (text) => console.log(text),
 *   onClose: () => console.log('closed'),
 * });
 * channel.send('{"jsonrpc":"2.0","id":1,"method":"ping"}');
 * ```
 * @author MathAid
 */

export { openChannel } from './channel.ts';
export { ChannelError } from './channel.error.ts';
export { transportUrl } from './channel.utils.ts';
export type {
  IChannel,
  IChannelOptions,
  TChannelErrorCode,
  TRunnerTransport,
} from './channel.types.ts';
