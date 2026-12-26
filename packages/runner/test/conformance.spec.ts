/**
 * @fileoverview
 * @summary The reference server keeps every rule of the protocol, and the rules find a server that breaks one.
 * @description
 * The second part puts a proxy between the conformance runner and the server. The proxy
 * breaks the messages in one way, and the rule for that promise must fail:
 *
 * ```text
 *   conformance runner <--> proxy (one fault) <--> reference server
 * ```
 * @author MathAid
 */

import type { AddressInfo } from 'node:net';

import { runConformance } from '@tsdocurator/runner-protocol';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket, WebSocketServer } from 'ws';

import { serveRunner, type IRunningRunner } from '../src/index.ts';

/** The token of the test server. */
const TOKEN = 'conformance-token';

/** The server. */
let runner: IRunningRunner;

beforeAll(async () => {
  runner = await serveRunner({ port: 0, token: TOKEN, maxRuns: 16 });
});

afterAll(async () => {
  await runner.close();
});

/** A JSON-RPC message, with the fields that the faults read. */
interface ILooseMessage {
  /** The id. */
  id?: unknown;
  /** The method. */
  method?: string;
  /** The parameters. */
  params?: Record<string, unknown>;
  /** The result. */
  result?: Record<string, unknown>;
  /** The error. */
  error?: Record<string, unknown>;
}

/** A fault: it changes a message, drops it (`[]`), or adds more. */
interface IFault {
  /** What the server does wrong. */
  readonly name: string;
  /** The rule that must fail. */
  readonly rule: string;
  /** Changes a message of the client. */
  readonly client?: (message: ILooseMessage) => ILooseMessage[];
  /** Changes a message of the server. */
  readonly server?: (message: ILooseMessage) => ILooseMessage[];
}

/**
 * @summary Returns a fault function for the messages with one method.
 * @param {string} method The method.
 * @param {(params: Record<string, unknown>) => Record<string, unknown> | undefined} change Returns the new parameters, or `undefined` to drop the message.
 * @returns {(message: ILooseMessage) => ILooseMessage[]} The function.
 */
function on(
  method: string,
  change: (params: Record<string, unknown>) => Record<string, unknown> | undefined,
): (message: ILooseMessage) => ILooseMessage[] {
  return (message) => {
    if (message.method !== method) {
      return [message];
    }
    const params = change(message.params ?? {});
    return params === undefined ? [] : [{ ...message, params }];
  };
}

/**
 * @summary Returns a fault function for the errors with one code.
 * @param {number} code The code.
 * @param {(message: ILooseMessage) => ILooseMessage} change Returns the new message.
 * @returns {(message: ILooseMessage) => ILooseMessage[]} The function.
 */
function onError(
  code: number,
  change: (message: ILooseMessage) => ILooseMessage,
): (message: ILooseMessage) => ILooseMessage[] {
  return (message) => [message.error?.['code'] === code ? change(message) : message];
}

/** One fault for each promise that a proxy can break. */
const FAULTS: readonly IFault[] = [
  {
    name: 'takes any origin',
    rule: 'origin',
  },
  {
    name: 'does not check the token',
    rule: 'unauthorized',
    client: on('initialize', (params) => ({ ...params, token: TOKEN })),
  },
  {
    name: 'has no list of its versions',
    rule: 'unsupported-version',
    server: onError(-32003, ({ id, error }) => ({ id, error: { ...error, data: {} } })),
  },
  {
    name: 'answers a notification',
    rule: 'unknown-notification',
    client: (message) => [
      message,
      ...(message.method === '$/future' ? [{ id: 'extra', method: 'ping' }] : []),
    ],
  },
  {
    name: 'refuses an unknown field',
    rule: 'unknown-field',
    client: on('initialize', (params) => ('future' in params ? {} : params)),
  },
  {
    name: 'accepts a wrong hash',
    rule: 'environment-hash',
    server: onError(-32602, ({ id }) => ({
      id,
      result: { hash: `sha256-${'0'.repeat(64)}`, cached: true },
    })),
  },
  {
    name: 'cuts a character in two',
    rule: 'output',
    server: on('run/output', (params) => ({
      ...params,
      data: String(params['data']).replace('世', '\uFFFD\uFFFD'),
    })),
  },
  {
    name: 'loses a piece of the output',
    rule: 'output',
    server: on('run/output', (params) => (params['seq'] === 1 ? undefined : params)),
  },
  {
    name: 'starts the numbers of the output at 1',
    rule: 'output',
    server: on('run/output', (params) => ({ ...params, seq: Number(params['seq']) + 1 })),
  },
  {
    name: 'does not tell the exit code',
    rule: 'exit-code',
    server: on('run/exit', ({ code: _code, ...params }) => params),
  },
  {
    name: 'loses the input',
    rule: 'stdin',
    client: on('run/stdin', ({ data: _data, ...params }) => params),
  },
  {
    name: 'does not stop a run',
    rule: 'stop',
    client: on('run/stop', () => undefined),
  },
  {
    name: 'reports every end as a normal one',
    rule: 'timeout',
    server: on('run/exit', (params) => ({ ...params, reason: 'exit' })),
  },
  {
    name: 'sends more than its limit',
    rule: 'output-limit',
    server: on('run/output', (params) => ({ ...params, data: String(params['data']).repeat(2) })),
  },
  {
    name: 'has no problems for a compile error',
    rule: 'compile-error',
    server: onError(-32008, ({ id, error }) => ({ id, error: { ...error, data: {} } })),
  },
  {
    name: 'answers a canceled request two times',
    rule: 'cancel',
    server: (message) =>
      message.id === 2 && message.method === undefined ? [message, message] : [message],
  },
  {
    name: 'leaves an import in the module',
    rule: 'web',
    server: (message) => {
      const module = message.result?.['module'] as { /** The code. */ code: string } | undefined;
      return [
        module === undefined
          ? message
          : {
              ...message,
              result: { ...message.result, module: { code: `import 'a';\n${module.code}` } },
            },
      ];
    },
  },
  {
    name: 'breaks the schema',
    rule: 'exit-code',
    server: on('run/exit', (params) => ({ ...params, durationMs: 'fast' })),
  },
];

/**
 * @summary Runs one rule against the server through a proxy with one fault.
 * @param {IFault} fault The fault.
 * @param {string} rule The rule.
 * @returns {Promise<string>} The status and the detail.
 */
async function throughProxy(fault: IFault, rule: string): Promise<string> {
  const proxy = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await new Promise((resolve) => proxy.once('listening', resolve));
  proxy.on('connection', (client) => {
    const upstream = new WebSocket(runner.url);
    const early: string[] = [];
    const relay = (
      data: unknown,
      change: ((message: ILooseMessage) => ILooseMessage[]) | undefined,
      send: (text: string) => void,
    ): void => {
      const message = JSON.parse(String(data)) as ILooseMessage;
      for (const item of change?.(message) ?? [message]) {
        send(JSON.stringify({ jsonrpc: '2.0', ...item }));
      }
    };
    client.on('message', (data) =>
      relay(data, fault.client, (text) =>
        upstream.readyState === WebSocket.OPEN ? upstream.send(text) : early.push(text),
      ),
    );
    upstream.on('open', () => early.forEach((text) => upstream.send(text)));
    upstream.on('message', (data) => relay(data, fault.server, (text) => client.send(text)));
    // The runner can leave before the connection to the server is open.
    upstream.on('error', () => client.close());
    client.on('close', () => upstream.terminate());
    upstream.on('close', () => client.close());
  });
  try {
    const [result] = await runConformance({
      url: `ws://127.0.0.1:${(proxy.address() as AddressInfo).port}/`,
      transports: ['websocket'],
      token: TOKEN,
      rules: [rule],
      // A fault can be a message that never comes, so its limit is short. A server that works
      // gets the time that a busy computer needs.
      timeoutMs: fault.client === undefined && fault.server === undefined ? 20_000 : 2500,
    });
    return `${result?.status} ${result?.detail ?? ''}`.trim();
  } finally {
    proxy.close();
    proxy.clients.forEach((client) => client.terminate());
  }
}

describe('the reference server', () => {
  it('keeps every rule on both transports', async () => {
    const results = await runConformance({ url: runner.url, token: TOKEN });
    expect(results.filter((result) => result.status !== 'pass')).toEqual([]);
    expect(results.length).toBeGreaterThan(50);
  }, 60_000);
});

describe('the conformance runner', () => {
  it.concurrent.each(FAULTS)('finds a server that $name', async (fault) => {
    expect(await throughProxy(fault, fault.rule)).toMatch(/^fail /);
  });

  it('passes the same rules through a proxy with no fault', async () => {
    const rules = [...new Set(FAULTS.map((fault) => fault.rule))].filter(
      // The proxy does not check the origin.
      (rule) => rule !== 'origin',
    );
    const results = await Promise.all(
      rules.map(async (rule) => [rule, await throughProxy({ name: 'works', rule }, rule)]),
    );
    expect(results.filter(([, status]) => status !== 'pass')).toEqual([]);
  }, 30_000);
});
