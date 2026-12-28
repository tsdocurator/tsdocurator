/**
 * @fileoverview
 * @summary The I/O of the local server.
 * @description
 * Only this file of the module opens a port and reads files. The main file makes the answers.
 * @author MathAid
 */

import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import type { IAnswer, IEntry, IRunningServer } from './serve.types.ts';

/**
 * @summary Looks at a path.
 * @param {string} path The path.
 * @returns {IEntry | undefined} What is there, or `undefined`.
 */
export function entryAt(path: string): IEntry | undefined {
  const stats = statSync(path, { throwIfNoEntry: false });
  return stats === undefined
    ? undefined
    : { isFolder: stats.isDirectory(), isFile: stats.isFile(), size: stats.size };
}

/**
 * @summary Starts an HTTP server on `127.0.0.1`.
 * @param {(method: string, url: string) => IAnswer} answer Makes the answer to a request.
 * @param {number} port The port. `0` picks a free port.
 * @returns {Promise<IRunningServer>} The running server.
 * @throws {Error} When the port is not free.
 */
export async function startServer(
  answer: (method: string, url: string) => IAnswer,
  port: number,
): Promise<IRunningServer> {
  const server = createServer((request, response) => {
    const { status, headers, text, file } = answer(request.method ?? 'GET', request.url ?? '/');
    response.writeHead(status, headers ?? {});
    if (file === undefined) {
      response.end(text);
    } else {
      createReadStream(file).pipe(response);
    }
  });
  await new Promise<void>((done, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', () => done());
  });
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
    server,
    close: () => new Promise<void>((done) => server.close(() => done())),
  };
}
