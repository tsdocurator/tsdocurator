/**
 * @fileoverview
 * @summary The reference server of the runner protocol: WebSocket and HTTP on one address.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { randomUUID } from 'node:crypto';
import type { IncomingMessage, OutgoingHttpHeaders, ServerResponse } from 'node:http';
import {
  PROTOCOL_VERSION,
  RUNTIME_KIND,
  sandboxPage,
  type ILimits,
} from '@tsdocurator/runner-protocol';
import { WebSocketServer } from 'ws';
import { LANGUAGES } from '../compile/index.ts';
import { createEnvironments } from '../environments/index.ts';
import { programNode } from '../node/index.ts';
import { readWorkspacePackages } from '../packages/index.ts';
import { after, every, logProblem } from '../runner.io.ts';
import { createSession } from '../session/index.ts';
import type { IRunnerServices, ISession } from '../session/session.types.ts';
import { ALIVE_MS, DEFAULT_LIMITS, INITIALIZE_MS, LOOPBACK, SANDBOX_HOST } from './server.const.ts';
import {
  defaultCache,
  makeHttpServer,
  nodeVersion,
  openPort,
  readBody,
  VERSION,
} from './server.io.ts';
import type { IRunnerOptions, IRunningRunner } from './server.types.ts';
import { hostName, isLoopback } from './server.utils.ts';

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
 * @throws {TypeError} When an origin of the options is not correct. Also when the sandbox page has
 * the host name of the runner or of a site.
 * @throws {NodeMissingError} When there is no Node.js that takes the rights of a program away.
 * @throws {Error} When the port is taken, or when a manifest cannot be read: the error of the system.
 *
 * @public
 */
export async function serveRunner(options: IRunnerOptions = {}): Promise<IRunningRunner> {
  // Without it no program is safe, so the server does not start.
  await programNode();
  const host = options.host ?? '127.0.0.1';
  const local = isLoopback(host) || host === '::1';
  const limits: ILimits = { ...DEFAULT_LIMITS, ...options.limits };
  const packages = readWorkspacePackages(options.workspace);
  const environments = await createEnvironments(
    options.environments ?? [],
    options.cache ?? defaultCache(),
    packages.names,
  );
  const maxRuns = options.maxRuns ?? 8;
  let runs = 0;
  const languages = [...LANGUAGES];
  const services: IRunnerServices = {
    runtimes: [
      { id: 'node', kind: RUNTIME_KIND.SERVER, version: nodeVersion(), languages },
      { id: 'web', kind: RUNTIME_KIND.WEB, version: 'es-module', languages },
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
    return origins.has(parsed.origin) || (local && isLoopback(parsed.hostname));
  };

  const maxClients = options.maxClients ?? 64;
  const maxMessage = limits.sourceBytes * 4 + 64 * 1024;
  let clients = 0;
  /** Starts a session, and ends its channel when the client does not send `initialize`. */
  const connect = (send: (text: string) => void, end: () => void): ISession => {
    clients += 1;
    const session = createSession(services, send);
    const stopTimer = after(INITIALIZE_MS, () => {
      if (!session.initialized()) {
        end();
      }
    });
    let open = true;
    return {
      ...session,
      close() {
        if (open) {
          open = false;
          clients -= 1;
          stopTimer();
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
    const stopAlive = every(ALIVE_MS, () => response.write(': alive\n\n'));
    response.on('close', () => {
      stopAlive();
      streams.delete(id);
      session.close();
    });
  };

  const server = makeHttpServer((request, response) => {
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
      logProblem(error instanceof Error ? error.message : error);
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
      const stopAlive = every(ALIVE_MS, () => {
        if (!answered) {
          client.terminate();
          return;
        }
        answered = false;
        client.ping();
      });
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
        stopAlive();
        session.close();
      });
    });
  });

  const port = await openPort(server, options.port ?? 4280, host);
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
