/**
 * @fileoverview
 * @summary The I/O of the server.
 * @description
 * Only this file of the module reads or changes something outside the process.
 * @author MathAid
 */

import { createServer, type IncomingMessage, type RequestListener, type Server } from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * @summary The version of the server, for `initialize`: the one of its package.
 * @type {string}
 */
export const VERSION: string = (
  createRequire(import.meta.url)('../../package.json') as {
    /** The version. */
    readonly version: string;
  }
).version;

/**
 * @summary Reads the body of a request.
 * @param {IncomingMessage} request The request.
 * @param {number} limit The largest size, in bytes.
 * @returns {Promise<string | undefined>} The text, or `undefined` when it is larger.
 */
export async function readBody(
  request: IncomingMessage,
  limit: number,
): Promise<string | undefined> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > limit) {
      return undefined;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * @summary Returns the version of the Node.js that runs the server.
 * @returns {string} The version, such as `24.16.0`.
 */
export function nodeVersion(): string {
  return process.versions.node;
}

/**
 * @summary Returns the default folder for the installed environments.
 * @returns {string} A folder in the home of the user.
 */
export function defaultCache(): string {
  return join(homedir(), '.cache', 'tsdocurator-runner');
}

/**
 * @summary Makes an HTTP server. It does not listen yet.
 * @param {RequestListener} answer Answers a request.
 * @returns {Server} The server.
 */
export function makeHttpServer(answer: RequestListener): Server {
  return createServer(answer);
}

/**
 * @summary Opens the port of a server.
 * @param {Server} server The server.
 * @param {number} port The port, or 0 for a free one.
 * @param {string} host The address to listen on.
 * @returns {Promise<number>} The port. The promise rejects when the port is not free.
 */
export async function openPort(server: Server, port: number, host: string): Promise<number> {
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      resolve();
    });
  });
  return (server.address() as AddressInfo).port;
}
