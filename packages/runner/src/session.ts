/**
 * @fileoverview
 * @summary The server side of the runner protocol for one client.
 * @description
 * A session reads the text of messages and sends the text of messages. It does not know the
 * transport, so WebSocket and HTTP have the same rules.
 *
 * ```text
 *   text --> JSON? --> JSON-RPC? --> initialized? --> method? --> parameters? --> the method
 *            -32700    -32600        -32002           -32601      -32602
 * ```
 *
 * The runs belong to the session: another client cannot see, stop or feed them. When the
 * session closes, its runs end.
 * @author MathAid
 */

import { randomUUID, timingSafeEqual, createHash } from 'node:crypto';

import {
  ERROR_CODE,
  PARAMS_DEFINITION,
  PROTOCOL_VERSION,
  environmentHash,
  schemaProblems,
  type ICancelParams,
  type IInitializeParams,
  type IInitializeResult,
  type ILimits,
  type IPrepareParams,
  type IPrepareResult,
  type IRunStartParams,
  type IRunStartResult,
  type IRunStdinParams,
  type IRunStopParams,
  type IRuntime,
  type TRequestId,
} from '@tsdocurator/runner-protocol';

import { compile, type IPackageSources } from './compile.ts';
import type { IEnvironments } from './environments.ts';
import { RunnerError } from './error.ts';
import { startProgram, type IProgram } from './process.ts';

/**
 * @summary What every session of a server shares.
 * @public
 */
export interface IRunnerServices {
  /** The runtimes, the preferred one first. */
  readonly runtimes: readonly IRuntime[];
  /** The limits of each client. */
  readonly limits: ILimits;
  /** The largest heap of a program, in megabytes. */
  readonly memoryMb: number;
  /** The environments. */
  readonly environments: IEnvironments;
  /** The packages for a run with no environment, or for a run in the environment folder. */
  readonly packagesFor: (environment: string | undefined) => IPackageSources;
  /** The token that a client must send, when there is one. */
  readonly token?: string;
  /** The version of the server. */
  readonly version: string;
  /** Takes one of the places for runs of the whole server, or returns `false` when all are taken. */
  readonly takePlace: () => boolean;
  /** Gives the place back. */
  readonly freePlace: () => void;
}

/**
 * @summary A session with one client.
 * @public
 */
export interface ISession {
  /** Reads the text of one message. */
  readonly receive: (text: string) => void;
  /** Ends the runs of the client. */
  readonly close: () => void;
  /** Whether the client sent a valid `initialize`. */
  readonly initialized: () => boolean;
}

/**
 * @summary A request or a notification, after the check of its shape.
 */
interface ICall {
  /** The id. A notification has none. */
  readonly id?: TRequestId;
  /** The method. */
  readonly method: string;
  /** The parameters. */
  readonly params?: unknown;
}

/**
 * @summary Compares two secrets in a time that does not depend on their text.
 * @param {string} left The first.
 * @param {string} right The second.
 * @returns {boolean} Whether they are the same.
 */
function sameSecret(left: string, right: string): boolean {
  const digest = (text: string): Buffer => createHash('sha256').update(text).digest();
  return timingSafeEqual(digest(left), digest(right));
}

/**
 * @summary Whether a file name stays in the folder of the run.
 * @param {string} name The name.
 * @returns {boolean} `false` for an absolute path, a drive, a backslash, or a part that is empty, `.` or `..`.
 */
function isSafeName(name: string): boolean {
  return (
    !/[\\:\0]/.test(name) && name.split('/').every((part) => part !== '' && !/^\.{1,2}$/.test(part))
  );
}

/**
 * @summary Whether a value is a JSON-RPC message with a method, or a response.
 * @param {unknown} value The value.
 * @returns {value is Readonly<Record<string, unknown>>} Whether it is.
 */
function isMessage(value: unknown): value is Readonly<Record<string, unknown>> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const message = value as Readonly<Record<string, unknown>>;
  const id = message['id'];
  return (
    message['jsonrpc'] === '2.0' &&
    (id === undefined || typeof id === 'string' || typeof id === 'number') &&
    (typeof message['method'] === 'string' || 'result' in message || 'error' in message)
  );
}

/**
 * @summary Starts a session.
 *
 * @example
 * Example 1: Connect a socket
 * ```ts
 * const session = createSession(services, (text) => socket.send(text));
 * socket.on('message', (data) => session.receive(String(data)));
 * socket.on('close', () => session.close());
 * ```
 *
 * @example
 * Example 2: A test with no socket
 * ```ts
 * const sent: string[] = [];
 * createSession(services, (text) => sent.push(text)).receive('{"jsonrpc":"2.0","id":1,"method":"ping"}');
 * ```
 *
 * @param {IRunnerServices} services What the sessions share.
 * @param {(text: string) => void} send Sends the text of one message.
 * @returns {ISession} The session.
 *
 * @public
 */
export function createSession(services: IRunnerServices, send: (text: string) => void): ISession {
  const runs = new Map<string, IProgram>();
  /** The requests with no response yet, and whether the client canceled them. */
  const pending = new Map<TRequestId, AbortController>();
  /** The runs of this client, with those that compile. */
  let places = 0;
  let ready = false;
  let closed = false;

  const post = (message: Readonly<Record<string, unknown>>): void => {
    if (!closed) {
      send(JSON.stringify({ jsonrpc: '2.0', ...message }));
    }
  };
  const fail = (id: TRequestId | null, code: number, message: string, data?: unknown): void =>
    post({ id, error: { code, message, ...(data === undefined ? {} : { data }) } });

  const initialize = (params: IInitializeParams): IInitializeResult => {
    if (params.protocolVersion !== PROTOCOL_VERSION) {
      throw new RunnerError(
        ERROR_CODE.UNSUPPORTED_VERSION,
        `The server speaks version ${PROTOCOL_VERSION} of the protocol.`,
        { supported: [PROTOCOL_VERSION] },
      );
    }
    if (services.token !== undefined && !sameSecret(params.token ?? '', services.token)) {
      throw new RunnerError(ERROR_CODE.UNAUTHORIZED, 'The token is missing or wrong.');
    }
    ready = true;
    return {
      protocolVersion: PROTOCOL_VERSION,
      server: { name: 'tsdocurator-runner', version: services.version },
      runtimes: services.runtimes,
      limits: services.limits,
      stdin: true,
      environments: services.environments.ready(),
    };
  };

  const prepare = async (params: IPrepareParams): Promise<IPrepareResult> => {
    if (environmentHash(params.manifest) !== params.hash) {
      throw new RunnerError(ERROR_CODE.INVALID_PARAMS, 'The hash is not the hash of the manifest.');
    }
    const job = services.environments.prepare(params.hash);
    if (job === undefined) {
      throw new RunnerError(
        ERROR_CODE.UNKNOWN_ENVIRONMENT,
        'The operator of the server did not add this environment.',
      );
    }
    try {
      return { hash: params.hash, cached: (await job).cached };
    } catch (error) {
      // The log of the install has paths of the server, so the client gets no details.
      console.error(
        `tsdocurator-runner: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new RunnerError(
        ERROR_CODE.ENVIRONMENT_FAILED,
        'The environment could not be installed.',
      );
    }
  };

  const freePlace = (): void => {
    places -= 1;
    services.freePlace();
  };

  const launch = async (runId: string, code: string, timeoutMs: number): Promise<() => void> => {
    // The output waits until the client has the result of run/start.
    const early: (() => void)[] = [];
    let started = false;
    let seq = 0;
    const program = await startProgram({
      code,
      timeoutMs,
      outputBytes: services.limits.outputBytes,
      memoryMb: services.memoryMb,
      onOutput(stream, data) {
        const params = { runId, seq, stream, data };
        seq += 1;
        const emit = (): void => post({ method: 'run/output', params });
        if (started) {
          emit();
        } else {
          early.push(emit);
        }
      },
    });
    runs.set(runId, program);
    if (closed) {
      program.stop();
    }
    return () => {
      started = true;
      for (const emit of early) {
        emit();
      }
      void program.done.then((exit) => {
        runs.delete(runId);
        freePlace();
        post({ method: 'run/exit', params: { runId, ...exit } });
      });
    };
  };

  /** Compiles and starts a run. The second value runs after the client has the result. */
  const start = async (
    params: IRunStartParams,
    signal: AbortSignal,
  ): Promise<readonly [IRunStartResult, (() => void)?]> => {
    if (!params.files.every((file) => isSafeName(file.name))) {
      throw new RunnerError(
        ERROR_CODE.INVALID_PARAMS,
        'A file name must be a relative path with "/".',
      );
    }
    const names = params.files.map((file) => file.name);
    if (!names.includes(params.entry) || new Set(names).size !== names.length) {
      throw new RunnerError(
        ERROR_CODE.INVALID_PARAMS,
        'The entry must be one of the files, and each name must be there one time.',
      );
    }
    const runtime = services.runtimes.find((item) => item.id === params.runtime);
    if (runtime === undefined) {
      throw new RunnerError(
        ERROR_CODE.UNKNOWN_RUNTIME,
        `The server has no runtime "${params.runtime}".`,
      );
    }
    const size = params.files.reduce((sum, file) => sum + Buffer.byteLength(file.code), 0);
    if (size > services.limits.sourceBytes) {
      throw new RunnerError(
        ERROR_CODE.TOO_LARGE,
        `The source is over ${services.limits.sourceBytes} bytes.`,
      );
    }
    const folder =
      params.environment === undefined
        ? undefined
        : services.environments.folderOf(params.environment);
    if (params.environment !== undefined && folder === undefined) {
      throw new RunnerError(ERROR_CODE.UNKNOWN_ENVIRONMENT, 'The environment is not prepared.');
    }
    if (places >= services.limits.runs || !services.takePlace()) {
      throw new RunnerError(ERROR_CODE.RATE_LIMITED, 'Too many programs run at the same time.', {
        retryAfterMs: 1000,
      });
    }
    places += 1;
    let running = false;
    try {
      const code = await compile({
        files: params.files,
        entry: params.entry,
        platform: runtime.kind === 'web' ? 'browser' : 'node',
        packages: services.packagesFor(folder),
      });
      if (signal.aborted) {
        throw new RunnerError(ERROR_CODE.CANCELLED, 'The client canceled the request.');
      }
      const runId = randomUUID();
      if (runtime.kind === 'web') {
        return [{ runId, module: { code } }];
      }
      const timeoutMs = Math.min(params.timeoutMs ?? Infinity, services.limits.timeoutMs);
      const begin = await launch(runId, code, timeoutMs);
      running = true;
      return [{ runId }, begin];
    } finally {
      if (!running) {
        freePlace();
      }
    }
  };

  const request = async (id: TRequestId, call: ICall): Promise<void> => {
    const abort = new AbortController();
    pending.set(id, abort);
    try {
      switch (call.method) {
        case 'initialize':
          post({ id, result: initialize(call.params as IInitializeParams) });
          break;
        case 'environment/prepare':
          post({ id, result: await prepare(call.params as IPrepareParams) });
          break;
        default: {
          const [result, begin] = await start(call.params as IRunStartParams, abort.signal);
          post({ id, result });
          begin?.();
        }
      }
    } catch (error) {
      if (error instanceof RunnerError) {
        fail(id, error.code, error.message, error.data);
      } else {
        console.error('tsdocurator-runner:', error);
        fail(id, ERROR_CODE.INTERNAL_ERROR, 'The server failed.');
      }
    } finally {
      pending.delete(id);
    }
  };

  const notify = (call: ICall): void => {
    switch (call.method) {
      case 'run/stdin': {
        const params = call.params as IRunStdinParams;
        const program = runs.get(params.runId);
        if (params.data !== undefined) {
          program?.write(params.data);
        }
        if (params.end === true) {
          program?.end();
        }
        break;
      }
      case 'run/stop':
        runs.get((call.params as IRunStopParams).runId)?.stop();
        break;
      case '$/cancelRequest':
        pending.get((call.params as ICancelParams).id)?.abort();
        break;
      default:
      // A notification that the server does not know changes nothing.
    }
  };

  return {
    initialized: () => ready,
    receive(text) {
      let value: unknown;
      try {
        value = JSON.parse(text);
      } catch {
        fail(null, ERROR_CODE.PARSE_ERROR, 'The message is not JSON.');
        return;
      }
      if (!isMessage(value)) {
        fail(null, ERROR_CODE.INVALID_REQUEST, 'The message is not a JSON-RPC 2.0 message.');
        return;
      }
      if (typeof value['method'] !== 'string') {
        // A response. The server sends no requests.
        return;
      }
      const call = value as unknown as ICall;
      const definition = PARAMS_DEFINITION[call.method];
      if (call.id === undefined) {
        if (
          ready &&
          definition !== undefined &&
          schemaProblems(definition, call.params).length === 0
        ) {
          notify(call);
        }
        return;
      }
      if (call.method === 'ping') {
        post({ id: call.id, result: {} });
        return;
      }
      if (!['initialize', 'environment/prepare', 'run/start'].includes(call.method)) {
        fail(call.id, ERROR_CODE.METHOD_NOT_FOUND, `The server has no method "${call.method}".`);
        return;
      }
      if (!ready && call.method !== 'initialize') {
        fail(call.id, ERROR_CODE.NOT_INITIALIZED, 'The first request must be initialize.');
        return;
      }
      const problems = schemaProblems(definition ?? '', call.params);
      if (problems.length > 0) {
        fail(
          call.id,
          ERROR_CODE.INVALID_PARAMS,
          `The parameters are not valid: ${problems.join(' ')}`,
        );
        return;
      }
      if (pending.has(call.id)) {
        fail(call.id, ERROR_CODE.INVALID_REQUEST, 'Another request has the same id.');
        return;
      }
      void request(call.id, call);
    },
    close() {
      closed = true;
      for (const abort of pending.values()) {
        abort.abort();
      }
      for (const program of runs.values()) {
        program.stop();
      }
    },
  };
}
