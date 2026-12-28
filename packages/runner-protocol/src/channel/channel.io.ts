/**
 * @fileoverview
 * @summary The I/O of the channels.
 * @description
 * Only this file of the module reads or changes something outside the process.
 * @author MathAid
 */

import { ChannelError } from './channel.error.ts';
import type {
  IChannel,
  IChannelOptions,
  ISessionEvent,
  ISocketMessage,
  IStreamEvent,
} from './channel.types.ts';
import { readEvents, transportUrl } from './channel.utils.ts';

/**
 * @summary Opens a WebSocket channel.
 * @param {string} url The address of the server.
 * @param {IChannelOptions} options The options.
 * @returns {Promise<IChannel>} The channel.
 */
export function openWebSocket(url: string, options: IChannelOptions): Promise<IChannel> {
  return new Promise((resolve, reject) => {
    const headers =
      options.origin === undefined ? undefined : { headers: { origin: options.origin } };
    // The second argument with headers is an addition of Node.js.
    const socket = new WebSocket(transportUrl(url, 'websocket'), headers as unknown as string[]);
    let open = false;
    const timer = setTimeout(() => {
      reject(new ChannelError('timeout', url, `The server ${url} did not answer in time.`));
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
        reject(new ChannelError('refused', url, `The server ${url} refused the WebSocket.`));
      }
    };
  });
}

/**
 * @summary Opens an HTTP channel: a stream of events for the server, and a POST for each message of the client.
 * @param {string} url The address of the server.
 * @param {IChannelOptions} options The options.
 * @returns {Promise<IChannel>} The channel.
 * @throws {ChannelError} When the server does not answer, or does not start a session.
 */
export async function openHttp(url: string, options: IChannelOptions): Promise<IChannel> {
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
      throw new ChannelError(
        'refused',
        address,
        `The server ${address} answered with the status ${response.status}.`,
      );
    }
    events = readEvents(response.body);
    const first = await events.next();
    if (first.done !== true && first.value.type === 'session') {
      const session = JSON.parse(first.value.data) as ISessionEvent;
      post = typeof session.post === 'string' ? new URL(session.post, address).href : undefined;
    }
    if (post === undefined || new URL(post).origin !== new URL(address).origin) {
      abort.abort();
      throw new ChannelError(
        'no-session',
        address,
        `The server ${address} did not start a session.`,
      );
    }
  } catch (error) {
    if (error instanceof ChannelError) {
      throw error;
    }
    throw abort.signal.aborted
      ? new ChannelError('timeout', address, `The server ${address} did not answer in time.`)
      : new ChannelError('refused', address, `The server ${address} cannot be reached.`, {
          cause: error,
        });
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
