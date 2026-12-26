/**
 * @fileoverview
 * @summary The reference server of the runner protocol: WebSocket and HTTP on one address.
 * @description
 * A server that runs code must know who asks. A browser does not stop a page of another site
 * from opening a WebSocket to `127.0.0.1`, so the server checks two headers of each request:
 *
 * ```text
 *   Host     is one of the names of the server     stops DNS rebinding
 *   Origin   is on the list, or is not there       stops the pages of other sites
 *            "null" is never on the list           any site can make a sandboxed frame
 * ```
 *
 * The server also gives the sandbox page for the `web` examples (P-034). The page has a host
 * name of its own, so it has an origin of its own, and that origin is never on the list: a
 * program in the page cannot start a program on the server.
 *
 * ```text
 *   Host: 127.0.0.1:4280           the runner
 *   Host: sandbox.localhost:4280   the sandbox page, and nothing else
 * ```
 *
 * A program with no browser sends no `Origin`. It can use the server when it reaches it, so a
 * server for other computers needs a token.
 *
 * This server is a reference and a tool for authors. It is not hardened for a public network
 * (A-31, R-33).
 * @author MathAid
 */

import { randomUUID } from 'node:crypto';
import {
  createServer,
  type IncomingMessage,
  type OutgoingHttpHeaders,
  type ServerResponse,
} from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { PROTOCOL_VERSION, sandboxPage, type ILimits } from '@tsdocurator/runner-protocol';
import { WebSocketServer } from 'ws';

import { LANGUAGES } from './compile.ts';
import { createEnvironments } from './environments.ts';
import { programNode } from './node.ts';
import { readWorkspacePackages } from './packages.ts';
import { createSession, type IRunnerServices, type ISession } from './session.ts';

/**
 * @summary The version of the server, for `initialize`: the one of its package.
 * @type {string}
 */
const VERSION: string = (
  createRequire(import.meta.url)('../package.json') as {
    /** The version. */
    readonly version: string;
  }
).version;

/**
 * @summary The time that a new client has for `initialize`, in milliseconds.
 * @type {number}
 */
const INITIALIZE_MS = 10_000;

/**
 * @summary The time between two signs of life on an open channel, in milliseconds.
 * @type {number}
 */
const ALIVE_MS = 25_000;

/**
 * @summary The names of this computer. A browser cannot give them to another computer.
 * @type {ReadonlySet<string>}
 */
const LOOPBACK: ReadonlySet<string> = new Set(['127.0.0.1', 'localhost', '[::1]']);

/**
 * @summary The host name of the sandbox page on a server for this computer. Browsers send every name under `localhost` to this computer, and such a name shares no cookies with `localhost` or `127.0.0.1`.
 * @type {string}
 */
const SANDBOX_HOST = 'sandbox.localhost';

/**
 * @summary The limits of a server when the options have none.
 * @type {ILimits}
 * @public
 */
export const DEFAULT_LIMITS: ILimits = {
  /** Enough for an example that waits for timers. */
  timeoutMs: 10_000,
  /** More than a page can show well. */
  outputBytes: 256 * 1024,
  /** Far more than an example. */
  sourceBytes: 256 * 1024,
  /** A reader looks at one or two examples. */
  runs: 2,
};

/**
 * @summary The options of {@linkcode serveRunner}.
 * @public
 */
export interface IRunnerOptions {
  /** The port. `0` picks a free port. Default: 4280. */
  readonly port?: number;
  /** The address to listen on. Default: `127.0.0.1`, for this computer only. */
  readonly host?: string;
  /** The folder of the documented workspace. Its packages come from their source. */
  readonly workspace?: string;
  /** The `package.json` files of the environments. */
  readonly environments?: readonly string[];
  /** The folder for installed environments. Default: `~/.cache/tsdocurator-runner`. */
  readonly cache?: string;
  /** The origins of the sites that can use the server, for example `https://docs.example.com`. The sites of this computer can use a server that listens on this computer only. */
  readonly origins?: readonly string[];
  /** More names of the server in the `Host` header, for example `run.example.com`. */
  readonly hosts?: readonly string[];
  /** The public address of the sandbox page, for example `https://docs-sandbox.example.net/`. Its host name must lead to this server and have no other use. Default: `http://sandbox.localhost:<port>/` on a server for this computer, and none on others. */
  readonly sandbox?: string;
  /** The token that each client must send. */
  readonly token?: string;
  /** The limits of each client. */
  readonly limits?: Partial<ILimits>;
  /** The number of runs at the same time for the whole server. Default: 8. */
  readonly maxRuns?: number;
  /** The number of clients at the same time. Default: 64. */
  readonly maxClients?: number;
  /** The largest heap of a program, in megabytes. Default: 256. */
  readonly memoryMb?: number;
}

/**
 * @summary A running server.
 * @public
 */
export interface IRunningRunner {
  /** The WebSocket address, for example `ws://127.0.0.1:4280/`. */
  readonly url: string;
  /** The address of the sandbox page, for `playground.sandbox` in the config of the docs. */
  readonly sandbox?: string;
  /** Ends every run and stops the server. */
  readonly close: () => Promise<void>;
}

/**
 * @summary Returns the name in a `Host` header, with no port.
 * @param {string | undefined} header The header.
 * @returns {string} The name in lower case, or `''` when the header is not valid.
 */
function hostName(header: string | undefined): string {
  try {
    return new URL(`http://${header ?? ''}`).hostname;
  } catch {
    return '';
  }
}

/**
 * @summary Reads the body of a request.
 * @param {IncomingMessage} request The request.
 * @param {number} limit The largest size, in bytes.
 * @returns {Promise<string | undefined>} The text, or `undefined` when it is larger.
 */
async function readBody(request: IncomingMessage, limit: number): Promise<string | undefined> {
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
 * @summary Starts the reference server.
 *
 * @example
 * Example 1: The examples of a workspace, for a site on this computer
 * ```ts
 * const runner = await serveRunner({ workspace: '/repo' });
 * console.log(runner.url); // ws://127.0.0.1:4280/
 * ```
 *
 * @example
 * Example 2: One more site and a token
 * ```ts
 * await serveRunner({ workspace: '/repo', origins: ['https://docs.example.com'], token: process.env.RUNNER_TOKEN });
 * ```
 *
 * @param {IRunnerOptions} [options] The options.
 * @returns {Promise<IRunningRunner>} The server, when it listens.
 *
 * @throws {TypeError} When an origin of the options is not an origin, or when the sandbox page has the host name of the runner or of a site.
 * @throws {Error} When the port is taken, when a manifest cannot be read, or when there is no Node.js that takes the rights of a program away.
 *
 * @public
 */
export async function serveRunner(options: IRunnerOptions = {}): Promise<IRunningRunner> {
  // Without it no program is safe, so the server does not start.
  await programNode();
  const host = options.host ?? '127.0.0.1';
  const local = LOOPBACK.has(host) || host === '::1';
  const limits: ILimits = { ...DEFAULT_LIMITS, ...options.limits };
  const packages = readWorkspacePackages(options.workspace);
  const environments = await createEnvironments(
    options.environments ?? [],
    options.cache ?? join(homedir(), '.cache', 'tsdocurator-runner'),
    packages.names,
  );
  const maxRuns = options.maxRuns ?? 8;
  let runs = 0;
  const languages = [...LANGUAGES];
  const services: IRunnerServices = {
    runtimes: [
      { id: 'node', kind: 'server', version: process.versions.node, languages },
      { id: 'web', kind: 'web', version: 'es-module', languages },
    ],
    limits,
    memoryMb: options.memoryMb ?? 256,
    environments,
    packagesFor: (folder) =>
      folder === undefined ? packages : { entries: packages.entries, folders: [folder] },
    ...(options.token === undefined ? {} : { token: options.token }),
    version: VERSION,
    takePlace() {
      if (runs >= maxRuns) {
        return false;
      }
      runs += 1;
      return true;
    },
    freePlace() {
      runs -= 1;
    },
  };

  const origins = new Set(
    (options.origins ?? []).map((origin) => {
      const parsed = new URL(origin);
      if (!/^https?:$/.test(parsed.protocol)) {
        throw new TypeError(`"${origin}" is not an origin, such as https://docs.example.com.`);
      }
      return parsed.origin;
    }),
  );
  const hosts = new Set([
    ...(local ? LOOPBACK : []),
    ...(options.hosts ?? []).map((name) => hostName(name)),
  ]);
  const sandboxHost =
    options.sandbox === undefined
      ? local
        ? SANDBOX_HOST
        : undefined
      : new URL(options.sandbox).hostname;
  if (
    sandboxHost !== undefined &&
    (hosts.has(sandboxHost) || [...origins].some((each) => new URL(each).hostname === sandboxHost))
  ) {
    throw new TypeError(
      `The sandbox page needs a host name of its own, and "${sandboxHost}" is a name of the runner or of a site.`,
    );
  }
  /** The sites that can show the sandbox page in a frame: those that can use the runner. */
  const framers = [
    ...origins,
    ...(local ? ['http://localhost:*', 'http://127.0.0.1:*', 'https://localhost:*'] : []),
  ];
  /** The HTML of the sandbox page. It needs the port, so it comes when the server listens. */
  let sandboxHtml = '';
  /** Whether a request comes to a name of the server, from a site on the list. */
  const isAllowed = (request: IncomingMessage): boolean => {
    if (!hosts.has(hostName(request.headers.host))) {
      return false;
    }
    const { origin } = request.headers;
    if (origin === undefined) {
      return true;
    }
    if (origin === 'null' || !URL.canParse(origin)) {
      return false;
    }
    const parsed = new URL(origin);
    return origins.has(parsed.origin) || (local && LOOPBACK.has(parsed.hostname));
  };

  const maxClients = options.maxClients ?? 64;
  const maxMessage = limits.sourceBytes * 4 + 64 * 1024;
  let clients = 0;
  /** Starts a session, and ends its channel when the client does not send `initialize`. */
  const connect = (send: (text: string) => void, end: () => void): ISession => {
    clients += 1;
    const session = createSession(services, send);
    const timer = setTimeout(() => {
      if (!session.initialized()) {
        end();
      }
    }, INITIALIZE_MS);
    let open = true;
    return {
      ...session,
      close() {
        if (open) {
          open = false;
          clients -= 1;
          clearTimeout(timer);
          session.close();
        }
      },
    };
  };

  /** The sessions of the HTTP transport, by the id in the address of their messages. */
  const streams = new Map<string, ISession>();
  const answer = (
    response: ServerResponse,
    status: number,
    headers: OutgoingHttpHeaders,
    text = '',
  ): void => {
    response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', ...headers });
    response.end(text);
  };

  const openStream = (
    response: ServerResponse,
    headers: OutgoingHttpHeaders,
    path: string,
  ): void => {
    const id = randomUUID();
    response.writeHead(200, {
      ...headers,
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store',
      // A proxy such as nginx must not hold the events back.
      'x-accel-buffering': 'no',
    });
    const session = connect(
      (text) => response.write(`data: ${text}\n\n`),
      () => response.end(),
    );
    streams.set(id, session);
    response.write(
      `event: session\ndata: ${JSON.stringify({ post: `${path}?session=${id}` })}\n\n`,
    );
    const alive = setInterval(() => response.write(': alive\n\n'), ALIVE_MS);
    response.on('close', () => {
      clearInterval(alive);
      streams.delete(id);
      session.close();
    });
  };

  const server = createServer((request, response) => {
    void (async () => {
      if (sandboxHost !== undefined && hostName(request.headers.host) === sandboxHost) {
        const isGet = request.method === 'GET' || request.method === 'HEAD';
        answer(
          response,
          isGet ? 200 : 405,
          {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store',
            'content-security-policy': `frame-ancestors ${framers.join(' ') || "'none'"}`,
            // An endless loop in a program must not stop the page of the docs.
            'origin-agent-cluster': '?1',
            'x-content-type-options': 'nosniff',
          },
          request.method === 'GET' ? sandboxHtml : '',
        );
        return;
      }
      if (!isAllowed(request)) {
        answer(response, 403, {}, 'This server does not accept requests from this site.');
        return;
      }
      const { origin } = request.headers;
      const headers: OutgoingHttpHeaders = {
        vary: 'Origin',
        ...(origin === undefined ? {} : { 'access-control-allow-origin': origin }),
      };
      const url = new URL(request.url ?? '/', 'http://runner.invalid');
      if (request.method === 'OPTIONS') {
        answer(response, 204, {
          ...headers,
          'access-control-allow-methods': 'GET, POST',
          'access-control-allow-headers': 'content-type',
          // Chrome asks this when a public site calls this computer.
          'access-control-allow-private-network': 'true',
        });
      } else if (request.method === 'GET') {
        if (request.headers.accept?.includes('text/event-stream') !== true) {
          answer(
            response,
            200,
            headers,
            `tsdocurator runner, version ${PROTOCOL_VERSION} of the protocol.\n`,
          );
        } else if (clients >= maxClients) {
          answer(response, 503, headers, 'The server has too many clients.');
        } else {
          openStream(response, headers, url.pathname);
        }
      } else if (request.method === 'POST') {
        const session = streams.get(url.searchParams.get('session') ?? '');
        if (session === undefined) {
          answer(response, 404, headers, 'The session is not there.');
          return;
        }
        const text = await readBody(request, maxMessage);
        if (text === undefined) {
          answer(response, 413, { ...headers, connection: 'close' }, 'The message is too large.');
          return;
        }
        answer(response, 202, headers);
        session.receive(text);
      } else {
        answer(response, 405, { ...headers, allow: 'GET, POST, OPTIONS' });
      }
    })().catch((error: unknown) => {
      // The client went away, or the request was broken.
      console.error('tsdocurator-runner:', error instanceof Error ? error.message : error);
      response.destroy();
    });
  });

  const sockets = new WebSocketServer({
    noServer: true,
    maxPayload: maxMessage,
    perMessageDeflate: false,
  });
  server.on('upgrade', (request, socket, head) => {
    const status = !isAllowed(request)
      ? '403 Forbidden'
      : clients >= maxClients
        ? '503 Service Unavailable'
        : '';
    if (status !== '') {
      socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
      return;
    }
    sockets.handleUpgrade(request, socket, head, (client) => {
      const session = connect(
        (text) => client.send(text),
        () => client.close(4001, 'No initialize'),
      );
      let answered = true;
      const alive = setInterval(() => {
        if (!answered) {
          client.terminate();
          return;
        }
        answered = false;
        client.ping();
      }, ALIVE_MS);
      client.on('pong', () => {
        answered = true;
      });
      client.on('message', (data, binary) => {
        if (binary) {
          client.close(1003, 'Text only');
        } else {
          session.receive((data as Buffer).toString('utf8'));
        }
      });
      client.on('error', () => client.terminate());
      client.on('close', () => {
        clearInterval(alive);
        session.close();
      });
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 4280, host, () => {
      server.off('error', reject);
      resolve();
    });
  });
  const { port } = server.address() as AddressInfo;
  const sandbox =
    sandboxHost === undefined
      ? undefined
      : new URL(options.sandbox ?? `http://${sandboxHost}:${port}/`).href;
  if (sandbox !== undefined) {
    sandboxHtml = sandboxPage(sandbox);
  }
  return {
    url: `ws://${host.includes(':') ? `[${host}]` : host}:${port}/`,
    ...(sandbox === undefined ? {} : { sandbox }),
    close: () =>
      new Promise((resolve) => {
        for (const client of sockets.clients) {
          client.terminate();
        }
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
