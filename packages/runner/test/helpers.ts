/**
 * @fileoverview
 * @summary A small client for the tests of the reference server.
 * @author MathAid
 */

import {
  openChannel,
  PROTOCOL_VERSION,
  type IRpcError,
  type IRunExitParams,
  type IRunOutputParams,
  type IRunStartResult,
  type TRunnerTransport,
} from '@tsdocurator/runner-protocol';

/** What a run gave. */
export interface IRunReport {
  /** The error of `run/start`, when it did not start. */
  readonly error?: IRpcError;
  /** The text of stdout. */
  readonly stdout: string;
  /** The text of stderr. */
  readonly stderr: string;
  /** The end of the run. A `web` run has none. */
  readonly exit?: IRunExitParams;
  /** The module of a `web` run. */
  readonly module?: string;
}

/** The options of a run. */
export interface IRunOptions {
  /** The runtime. Default: `node`. */
  readonly runtime?: string;
  /** The hash of the environment. */
  readonly environment?: string;
}

/** A client of a server. */
export interface ITestClient {
  /** Sends a request and returns its response. */
  readonly request: (method: string, params: unknown) => Promise<ITestResponse>;
  /** Runs files. The first one is the entry. */
  readonly run: (
    files: Readonly<Record<string, string>>,
    options?: IRunOptions,
  ) => Promise<IRunReport>;
  /** Closes the channel. */
  readonly close: () => void;
}

/** A response. */
export interface ITestResponse {
  /** The id. */
  readonly id?: unknown;
  /** The result. */
  readonly result?: unknown;
  /** The error. */
  readonly error?: IRpcError;
}

/**
 * @summary Connects to a server and sends `initialize`.
 * @param {string} url The address.
 * @param {TRunnerTransport} [transport] The transport.
 * @returns {Promise<ITestClient>} The client.
 */
export async function connect(url: string, transport?: TRunnerTransport): Promise<ITestClient> {
  const responses = new Map<unknown, (response: ITestResponse) => void>();
  const output: IRunOutputParams[] = [];
  const exits = new Map<string, IRunExitParams>();
  const waiting = new Map<string, (exit: IRunExitParams) => void>();
  const channel = await openChannel(url, {
    ...(transport === undefined ? {} : { transport }),
    onMessage(text) {
      const message = JSON.parse(text) as ITestResponse & Readonly<Record<string, unknown>>;
      if (message['method'] === 'run/output') {
        output.push(message['params'] as IRunOutputParams);
      } else if (message['method'] === 'run/exit') {
        const exit = message['params'] as IRunExitParams;
        exits.set(exit.runId, exit);
        waiting.get(exit.runId)?.(exit);
      } else {
        responses.get(message.id)?.(message);
      }
    },
  });
  let next = 1;
  const request = (method: string, params: unknown): Promise<ITestResponse> =>
    new Promise((resolve) => {
      const id = next;
      next += 1;
      responses.set(id, resolve);
      channel.send(JSON.stringify({ jsonrpc: '2.0', id, method, params }));
    });
  await request('initialize', {
    protocolVersion: PROTOCOL_VERSION,
    client: { name: 'test', version: '1' },
  });
  return {
    request,
    async run(files, options = {}) {
      const { result, error } = await request('run/start', {
        runtime: options.runtime ?? 'node',
        files: Object.entries(files).map(([name, code]) => ({ name, code })),
        entry: Object.keys(files)[0],
        ...(options.environment === undefined ? {} : { environment: options.environment }),
      });
      if (error !== undefined) {
        return { error, stdout: '', stderr: '' };
      }
      const { runId, module } = result as IRunStartResult;
      if (module !== undefined) {
        return { module: module.code, stdout: '', stderr: '' };
      }
      const exit =
        exits.get(runId) ??
        (await new Promise<IRunExitParams>((resolve) => waiting.set(runId, resolve)));
      const text = (stream: string): string =>
        output
          .filter((item) => item.runId === runId && item.stream === stream)
          .map((item) => item.data)
          .join('');
      return { exit, stdout: text('stdout'), stderr: text('stderr') };
    },
    close: channel.close,
  };
}
