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
 * @summary Returns the address of a server for one transport. Both transports have the same host and path.
 *
 * @example
 * Example 1: The HTTP address of a WebSocket address
 * ```ts
 * transportUrl('wss://run.example.com/tsdocurator', 'http'); // 'https://run.example.com/tsdocurator'
 * ```
 *
 * @example
 * Example 2: The address has the right scheme already
 * ```ts
 * transportUrl('ws://127.0.0.1:4280/', 'websocket'); // 'ws://127.0.0.1:4280/'
 * ```
 *
 * @param {string} url The address, with `ws`, `wss`, `http` or `https`.
 * @param {TRunnerTransport} transport The transport.
 * @returns {string} The address.
 *
 * @throws {TypeError} When the address is not valid, or has another scheme.
 *
 * @public
 */
export function transportUrl(url: string, transport: TRunnerTransport): string {
  const parsed = new URL(url);
  if (!/^(?:ws|http)s?:$/.test(parsed.protocol)) {
    throw new TypeError(`The address "${url}" is not a ws, wss, http or https address.`);
  }
  const secure = parsed.protocol === 'wss:' || parsed.protocol === 'https:';
  const scheme = transport === 'websocket' ? 'ws' : 'http';
  // The setter of `protocol` does not change between http and ws, so the text changes.
  return `${scheme}${secure ? 's' : ''}:${parsed.href.slice(parsed.protocol.length)}`;
}

/**
 * @summary One event of an event stream.
 */
interface IStreamEvent {
  /** The type. `message` when the event names none. */
  readonly type: string;
  /** The data. */
  readonly data: string;
}

/**
 * @summary A message event of a WebSocket.
 */
interface ISocketMessage {
  /** The data of the frame. */
  readonly data: unknown;
}

/**
 * @summary The data of the first event of an HTTP channel.
 */
interface ISessionEvent {
  /** The address for the messages of the client, relative to the address of the server. */
  readonly post?: unknown;
}

/**
 * @summary Reads the events of an event stream.
 * @param {ReadableStream<Uint8Array>} body The body of the response.
 * @returns {AsyncGenerator<IStreamEvent>} The events.
 */
async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<IStreamEvent> {
  const decoder = new TextDecoder();
  let rest = '';
  let type = 'message';
  let data: string[] = [];
  for await (const chunk of body) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split('\n');
    rest = lines.pop() ?? '';
    for (const raw of lines) {
      const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
      if (line === '') {
        if (data.length > 0) {
          yield { type, data: data.join('\n') };
        }
        type = 'message';
        data = [];
      } else if (line.startsWith('data:')) {
        data.push(line.slice(5).replace(/^ /, ''));
      } else if (line.startsWith('event:')) {
        type = line.slice(6).trim();
      }
    }
  }
}

/**
 * @summary Opens a WebSocket channel.
 * @param {string} url The address of the server.
 * @param {IChannelOptions} options The options.
 * @returns {Promise<IChannel>} The channel.
 */
function openWebSocket(url: string, options: IChannelOptions): Promise<IChannel> {
  return new Promise((resolve, reject) => {
    const headers =
      options.origin === undefined ? undefined : { headers: { origin: options.origin } };
    // The second argument with headers is an addition of Node.js.
    const socket = new WebSocket(transportUrl(url, 'websocket'), headers as unknown as string[]);
    let open = false;
    const timer = setTimeout(() => {
      reject(new Error(`The server ${url} did not answer in time.`));
      socket.close();
    }, options.timeoutMs ?? 5000);
    socket.onopen = () => {
      clearTimeout(timer);
      open = true;
      resolve({ send: (text) => socket.send(text), close: () => socket.close() });
    };
    socket.onmessage = (event: ISocketMessage) => options.onMessage(String(event.data));
    socket.onerror = () => {
      // The close event follows.
    };
    socket.onclose = () => {
      clearTimeout(timer);
      if (open) {
        options.onClose?.();
      } else {
        reject(new Error(`The server ${url} refused the WebSocket.`));
      }
    };
  });
}

/**
 * @summary Opens an HTTP channel: a stream of events for the server, and a POST for each message of the client.
 * @param {string} url The address of the server.
 * @param {IChannelOptions} options The options.
 * @returns {Promise<IChannel>} The channel.
 */
async function openHttp(url: string, options: IChannelOptions): Promise<IChannel> {
  const address = transportUrl(url, 'http');
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), options.timeoutMs ?? 5000);
  const origin: Record<string, string> =
    options.origin === undefined ? {} : { origin: options.origin };
  let post: string | undefined;
  let events: AsyncGenerator<IStreamEvent>;
  try {
    const response = await fetch(address, {
      headers: { accept: 'text/event-stream', ...origin },
      signal: abort.signal,
      cache: 'no-store',
    });
    if (!response.ok || response.body === null) {
      await response.body?.cancel();
      throw new Error(`The server ${address} answered with the status ${response.status}.`);
    }
    events = readEvents(response.body);
    const first = await events.next();
    if (first.done !== true && first.value.type === 'session') {
      const session = JSON.parse(first.value.data) as ISessionEvent;
      post = typeof session.post === 'string' ? new URL(session.post, address).href : undefined;
    }
    if (post === undefined || new URL(post).origin !== new URL(address).origin) {
      abort.abort();
      throw new Error(`The server ${address} did not start a session.`);
    }
  } finally {
    clearTimeout(timer);
  }
  let closed = false;
  const close = (): void => {
    if (!closed) {
      closed = true;
      abort.abort();
      options.onClose?.();
    }
  };
  void (async () => {
    try {
      for await (const event of events) {
        if (event.type === 'message' && !closed) {
          options.onMessage(event.data);
        }
      }
    } catch {
      // The stream broke. The channel is closed.
    }
    close();
  })();
  const target = post;
  // One request after the other keeps the order.
  let last: Promise<void> = Promise.resolve();
  return {
    send(text) {
      last = last.then(async () => {
        if (closed) {
          return;
        }
        try {
          const response = await fetch(target, {
            method: 'POST',
            headers: { 'content-type': 'application/json', ...origin },
            body: text,
            signal: abort.signal,
          });
          await response.body?.cancel();
          if (!response.ok) {
            close();
          }
        } catch {
          close();
        }
      });
    },
    close,
  };
}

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
 * @throws {Error} When the server refuses the channel or does not answer in time.
 *
 * @public
 */
export function openChannel(url: string, options: IChannelOptions): Promise<IChannel> {
  return options.transport === 'http' ? openHttp(url, options) : openWebSocket(url, options);
}
