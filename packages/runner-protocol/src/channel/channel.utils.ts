/**
 * @fileoverview
 * @summary The helpers of the channels.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import type { IStreamEvent, TRunnerTransport } from './channel.types.ts';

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
 * @summary Reads the events of an event stream.
 * @param {ReadableStream<Uint8Array>} body The body of the response.
 * @returns {AsyncGenerator<IStreamEvent>} The events.
 */
export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<IStreamEvent> {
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
