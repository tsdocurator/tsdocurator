/**
 * @fileoverview
 * @summary The types of the channels.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary The two transports of the protocol.
 * @public
 */
export type TRunnerTransport = 'websocket' | 'http';

/**
 * @summary The options of {@linkcode openChannel}.
 * @public
 */
export interface IChannelOptions {
  /** The transport. Default: `websocket`. */
  readonly transport?: TRunnerTransport;
  /** Gets the text of each message of the server. */
  readonly onMessage: (text: string) => void;
  /** Runs one time, when the channel closes after it was open. */
  readonly onClose?: () => void;
  /** The `Origin` header to send. Only Node.js can set it: a browser sends the origin of the page. */
  readonly origin?: string;
  /** The longest time to open the channel, in milliseconds. Default: 5000. */
  readonly timeoutMs?: number;
}

/**
 * @summary An open channel.
 * @public
 */
export interface IChannel {
  /** Sends the text of one message. The messages arrive in the order of the calls. */
  readonly send: (text: string) => void;
  /** Closes the channel. */
  readonly close: () => void;
}

/**
 * @summary One event of an event stream.
 */
export interface IStreamEvent {
  /** The type. `message` when the event names none. */
  readonly type: string;
  /** The data. */
  readonly data: string;
}

/**
 * @summary A message event of a WebSocket.
 */
export interface ISocketMessage {
  /** The data of the frame. */
  readonly data: unknown;
}

/**
 * @summary The data of the first event of an HTTP channel.
 */
export interface ISessionEvent {
  /** The address for the messages of the client, relative to the address of the server. */
  readonly post?: unknown;
}

/**
 * @summary What went wrong when a channel did not open.
 * @description
 * `timeout`: the server did not answer in time. `refused`: the server cannot be reached, or it does
 * not accept the client. `no-session`: the server answered, and it does not speak the protocol.
 * @public
 */
export type TChannelErrorCode = 'timeout' | 'refused' | 'no-session';
