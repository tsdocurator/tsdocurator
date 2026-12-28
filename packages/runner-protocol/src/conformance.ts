/**
 * @fileoverview
 * @summary The conformance runner: checks a server against the runner protocol.
 * @description
 * The author of a server runs it, for example in CI. It opens plain channels, sends raw
 * messages and checks one promise of the protocol in each rule. It does not use the client of
 * the site, so a pass means that any client of the protocol works.
 *
 * ```text
 *   for each transport
 *     for each rule   open a channel --> send messages --> compare the answers
 *                     and check every message of the server against the schema
 * ```
 *
 * A rule is skipped when the server does not have the part that it checks, for example a
 * `web` runtime.
 *
 * @example
 * Check a server in a test
 * ```ts
 * const results = await runConformance({ url: 'ws://127.0.0.1:4280/' });
 * for (const result of results) console.log(result.status, result.transport, result.rule, result.detail ?? '');
 * ```
 * @author MathAid
 */

import { createHash } from 'node:crypto';

import { openChannel, type IChannel, type TRunnerTransport } from './channel.ts';
import {
  ERROR_CODE,
  PROTOCOL_VERSION,
  type IInitializeResult,
  type IPrepareResult,
  type IRpcError,
  type IRunExitParams,
  type IRunOutputParams,
  type IRunStartParams,
  type IRunStartResult,
  type IRuntime,
  type TRequestId,
} from './messages.ts';
import { CONFORMANCE_PROGRAMS, OUTPUT_TEXT, type IConformancePrograms } from './programs.ts';
import { PARAMS_DEFINITION, RESULT_DEFINITION, schemaProblems } from './validate.ts';

/**
 * @summary The options of {@linkcode runConformance}.
 * @public
 */
export interface IConformanceOptions {
  /** The address of the server, with any of the schemes `ws`, `wss`, `http` and `https`. */
  readonly url: string;
  /** The transports to check. Default: both. */
  readonly transports?: readonly TRunnerTransport[];
  /** The token, when the server needs one. */
  readonly token?: string;
  /** Programs for languages that the conformance runner does not have, by language. */
  readonly programs?: Readonly<Record<string, IConformancePrograms>>;
  /** Only the rules with these names. */
  readonly rules?: readonly string[];
  /** The longest wait for one message, in milliseconds. Default: 10 000. */
  readonly timeoutMs?: number;
  /** The number of rules at the same time. Default: 3. */
  readonly jobs?: number;
}

/**
 * @summary The result of one rule on one transport.
 * @public
 */
export interface IConformanceResult {
  /** The name of the rule. */
  readonly rule: string;
  /** The transport. */
  readonly transport: TRunnerTransport;
  /** `skip` means that the server does not have the part that the rule checks. */
  readonly status: 'pass' | 'fail' | 'skip';
  /** Why the rule failed or was skipped. */
  readonly detail?: string;
}

/**
 * @summary A message of the server, as JSON.
 */
interface IRawMessage {
  /** The id of a response or a request. */
  readonly id?: TRequestId | null;
  /** The method of a request or a notification. */
  readonly method?: string;
  /** The parameters. */
  readonly params?: unknown;
  /** The result of a response. */
  readonly result?: unknown;
  /** The error of a response. */
  readonly error?: IRpcError;
}

/**
 * @summary Everything that a rule needs.
 */
interface IRuleContext {
  /** Opens a channel. Each one is a new client for the server. */
  readonly open: (origin?: string) => Promise<Probe>;
  /** Opens a channel and sends `initialize`. */
  readonly start: () => Promise<Probe>;
  /** The token of the options. */
  readonly token: string | undefined;
  /** The programs, by language. */
  readonly programs: Readonly<Record<string, IConformancePrograms>>;
}

/**
 * @summary A rule that does not apply to the server.
 */
class SkipRule extends Error {}

/**
 * @summary Fails the rule when a condition is false.
 * @param {boolean} condition The condition.
 * @param {string} message What the server must do.
 * @returns {void}
 * @throws {Error} When the condition is false.
 */
function expect(condition: boolean, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

/**
 * @summary Waits.
 * @param {number} ms The time in milliseconds.
 * @returns {Promise<void>}
 */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * @summary A raw client: it logs each message of the server and checks it against the schema.
 */
class Probe {
  /** The messages of the server, in order. */
  readonly messages: IRawMessage[] = [];

  /** The messages that break the schema. */
  readonly problems: string[] = [];

  /** The result of `initialize`. */
  info: IInitializeResult | undefined;

  /** Whether the server closed the channel. */
  closed = false;

  /** The channel. */
  #channel: IChannel | undefined;

  /** The methods of the requests that were sent, by id. */
  readonly #methods = new Map<TRequestId, string>();

  /** What waits for the next message. */
  readonly #waiting = new Set<() => void>();

  /** The number of the next request. */
  #next = 1;

  /** The longest wait for one message. */
  readonly #timeoutMs: number;

  /** @param {number} timeoutMs The longest wait for one message. */
  constructor(timeoutMs: number) {
    this.#timeoutMs = timeoutMs;
  }

  /**
   * @summary Opens the channel.
   * @param {string} url The address.
   * @param {TRunnerTransport} transport The transport.
   * @param {string | undefined} origin The `Origin` header.
   * @returns {Promise<void>}
   */
  async connect(
    url: string,
    transport: TRunnerTransport,
    origin: string | undefined,
  ): Promise<void> {
    this.#channel = await openChannel(url, {
      transport,
      ...(origin === undefined ? {} : { origin }),
      onMessage: (text) => this.#receive(text),
      onClose: () => {
        this.closed = true;
        this.#wake();
      },
    });
  }

  /** Runs everything that waits. */
  #wake(): void {
    for (const wake of [...this.#waiting]) {
      wake();
    }
  }

  /**
   * @summary Logs and checks one message.
   * @param {string} text The text.
   * @returns {void}
   */
  #receive(text: string): void {
    let message: IRawMessage;
    try {
      message = JSON.parse(text) as IRawMessage;
    } catch {
      this.problems.push(`The server sent text that is not JSON: ${text.slice(0, 80)}`);
      return;
    }
    let found: string[];
    if (message.method !== undefined) {
      const definition = PARAMS_DEFINITION[message.method];
      found = definition === undefined ? [] : schemaProblems(definition, message.params);
    } else if (message.error !== undefined) {
      found = schemaProblems('IErrorResponse', message);
    } else {
      const definition = RESULT_DEFINITION[this.#methods.get(message.id ?? '') ?? ''];
      found = [
        ...schemaProblems('IResultResponse', message),
        ...(definition === undefined ? [] : schemaProblems(definition, message.result)),
      ];
    }
    if (found.length > 0) {
      const name = message.method ?? this.#methods.get(message.id ?? '') ?? 'a response';
      this.problems.push(`The message for "${name}" breaks the schema: ${found.join(' ')}`);
    }
    this.messages.push(message);
    if (message.method === 'ping' && message.id !== undefined) {
      this.send({ jsonrpc: '2.0', id: message.id, result: {} });
    }
    this.#wake();
  }

  /**
   * @summary Sends text as it is.
   * @param {string} text The text.
   * @returns {void}
   */
  sendText(text: string): void {
    this.#channel?.send(text);
  }

  /**
   * @summary Sends a message.
   * @param {unknown} message The message.
   * @returns {void}
   */
  send(message: unknown): void {
    this.sendText(JSON.stringify(message));
  }

  /**
   * @summary Sends a notification.
   * @param {string} method The method.
   * @param {unknown} params The parameters.
   * @returns {void}
   */
  notify(method: string, params: unknown): void {
    this.send({ jsonrpc: '2.0', method, params });
  }

  /**
   * @summary Waits for a message that the server sent, or that it will send.
   * @param {(message: IRawMessage) => boolean} match Finds the message.
   * @param {string} what The message, for the error text.
   * @returns {Promise<IRawMessage>} The first message that matches.
   */
  async wait(match: (message: IRawMessage) => boolean, what: string): Promise<IRawMessage> {
    const end = Date.now() + this.#timeoutMs;
    for (;;) {
      const found = this.messages.find(match);
      if (found !== undefined) {
        return found;
      }
      expect(!this.closed, `The server closed the channel before it sent ${what}.`);
      const left = end - Date.now();
      expect(left > 0, `The server did not send ${what} in ${this.#timeoutMs} ms.`);
      await new Promise<void>((resolve) => {
        const done = (): void => {
          clearTimeout(timer);
          this.#waiting.delete(done);
          resolve();
        };
        const timer = setTimeout(done, left);
        this.#waiting.add(done);
      });
    }
  }

  /**
   * @summary Sends a request with no wait for its response.
   * @param {string} method The method.
   * @param {unknown} [params] The parameters.
   * @returns {number} The id.
   */
  post(method: string, params?: unknown): number {
    const id = this.#next;
    this.#next += 1;
    this.#methods.set(id, method);
    this.send({ jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) });
    return id;
  }

  /**
   * @summary Sends a request and waits for its response.
   * @param {string} method The method.
   * @param {unknown} [params] The parameters.
   * @returns {Promise<IRawMessage>} The response.
   */
  request(method: string, params?: unknown): Promise<IRawMessage> {
    const id = this.post(method, params);
    return this.wait(
      (message) => message.id === id && message.method === undefined,
      `the response of ${method}`,
    );
  }

  /**
   * @summary Sends a request that the server must refuse.
   * @param {string} method The method.
   * @param {unknown} params The parameters.
   * @param {number} code The error code.
   * @returns {Promise<IRpcError>} The error.
   */
  async refused(method: string, params: unknown, code: number): Promise<IRpcError> {
    const { error } = await this.request(method, params);
    expect(
      error !== undefined,
      `The server accepted ${method}. It must answer with the error ${code}.`,
    );
    expect(
      error.code === code,
      `${method} gave the error ${error.code} (${error.message}). It must be ${code}.`,
    );
    return error;
  }

  /**
   * @summary Starts a run that must start.
   * @param {IRunStartParams} params The parameters.
   * @returns {Promise<IRunStartResult>} The result.
   */
  async run(params: IRunStartParams): Promise<IRunStartResult> {
    const { result, error } = await this.request('run/start', params);
    expect(error === undefined, `run/start gave the error ${error?.code} (${error?.message}).`);
    return result as IRunStartResult;
  }

  /**
   * @summary Returns the output of a run until now.
   * @param {string} runId The run.
   * @returns {IRunOutputParams[]} The parameters of each `run/output`.
   */
  output(runId: string): IRunOutputParams[] {
    return this.messages
      .filter((message) => message.method === 'run/output')
      .map((message) => message.params as IRunOutputParams)
      .filter((params) => params.runId === runId);
  }

  /**
   * @summary Waits for the end of a run.
   * @param {string} runId The run.
   * @returns {Promise<IRunExitParams>} The parameters of `run/exit`.
   */
  async exit(runId: string): Promise<IRunExitParams> {
    const message = await this.wait(
      (item) => item.method === 'run/exit' && (item.params as IRunExitParams).runId === runId,
      'run/exit',
    );
    return message.params as IRunExitParams;
  }

  /** Closes the channel. */
  close(): void {
    this.#channel?.close();
  }
}

/**
 * @summary Returns the parameters of `initialize`.
 * @param {string | undefined} token The token.
 * @returns {Readonly<Record<string, unknown>>} The parameters.
 */
function initializeParams(token: string | undefined): Readonly<Record<string, unknown>> {
  return {
    protocolVersion: PROTOCOL_VERSION,
    client: { name: 'tsdocurator-conformance', version: '1' },
    ...(token === undefined ? {} : { token }),
  };
}

/**
 * @summary A runtime of the server, with the programs for one of its languages.
 */
interface IProgramSet {
  /** The runtime. */
  readonly runtime: IRuntime;
  /** The parameters of `run/start` for one program. */
  readonly params: (program: keyof IConformancePrograms) => IRunStartParams;
}

/**
 * @summary Finds a runtime that the conformance runner has programs for.
 * @param {Probe} probe The client, after `initialize`.
 * @param {IRuleContext} context The context.
 * @param {IRuntime['kind']} kind The kind of the runtime.
 * @returns {IProgramSet} The runtime and its programs.
 * @throws {SkipRule} When there is none.
 */
function programsFor(probe: Probe, context: IRuleContext, kind: IRuntime['kind']): IProgramSet {
  for (const runtime of probe.info?.runtimes ?? []) {
    const language = runtime.languages.find((name) => context.programs[name] !== undefined);
    const programs = language === undefined ? undefined : context.programs[language];
    if (runtime.kind === kind && programs !== undefined) {
      return {
        runtime,
        params: (program) => ({
          runtime: runtime.id,
          files: [{ name: `main.${language}`, code: programs[program] }],
          entry: `main.${language}`,
        }),
      };
    }
  }
  throw new SkipRule(
    `The server has no "${kind}" runtime that the conformance runner has programs for.`,
  );
}

/** The hash of a manifest that no server has. */
const UNKNOWN_HASH = `sha256-${'0'.repeat(64)}`;

/**
 * @summary The rules, by name. A rule throws when the server breaks its promise.
 * @type {Readonly<Record<string, (context: IRuleContext) => Promise<void>>>}
 */
const RULES: Readonly<Record<string, (context: IRuleContext) => Promise<void>>> = {
  /** The first request gets the version, the runtimes and the limits. */
  async initialize(context) {
    const probe = await context.start();
    expect(
      probe.info?.protocolVersion === PROTOCOL_VERSION,
      `The version must be ${PROTOCOL_VERSION}.`,
    );
    expect((probe.info?.runtimes.length ?? 0) > 0, 'The server must have one runtime or more.');
    const ids = probe.info?.runtimes.map((runtime) => runtime.id) ?? [];
    expect(new Set(ids).size === ids.length, 'Two runtimes have the same id.');
  },

  /** Every other request waits for `initialize`. */
  async 'not-initialized'(context) {
    const probe = await context.open();
    await probe.refused(
      'environment/prepare',
      { hash: UNKNOWN_HASH, manifest: '{}' },
      ERROR_CODE.NOT_INITIALIZED,
    );
  },

  /** A version that the server does not speak is an error with the versions that it speaks. */
  async 'unsupported-version'(context) {
    const probe = await context.open();
    const error = await probe.refused(
      'initialize',
      { ...initializeParams(context.token), protocolVersion: 999 },
      ERROR_CODE.UNSUPPORTED_VERSION,
    );
    expect(
      error.data?.supported?.includes(PROTOCOL_VERSION) === true,
      'data.supported must list the versions of the server.',
    );
  },

  /** A server with a token refuses a client that has none. */
  async unauthorized(context) {
    if (context.token === undefined) {
      throw new SkipRule('No token in the options.');
    }
    const probe = await context.open();
    await probe.refused('initialize', initializeParams(undefined), ERROR_CODE.UNAUTHORIZED);
    const other = await context.open();
    await other.refused(
      'initialize',
      initializeParams(`${context.token}x`),
      ERROR_CODE.UNAUTHORIZED,
    );
  },

  /** A page of another origin cannot use the server, and a page with an opaque origin cannot. */
  async origin(context) {
    // Without this, a server that accepts nobody passes.
    await context.start();
    for (const origin of ['https://conformance.invalid', 'null']) {
      let accepted = true;
      try {
        (await context.open(origin)).close();
      } catch {
        accepted = false;
      }
      expect(
        !accepted,
        `The server accepted a client with the origin "${origin}". It must have a list of allowed origins.`,
      );
    }
  },

  /** Text that is not JSON is an error with no id. */
  async 'parse-error'(context) {
    const probe = await context.start();
    probe.sendText('{"jsonrpc":');
    const { error } = await probe.wait(
      (message) => message.id === null,
      'an error with the id null',
    );
    expect(error?.code === ERROR_CODE.PARSE_ERROR, `The code must be ${ERROR_CODE.PARSE_ERROR}.`);
  },

  /** JSON that is not a message is an error. Version 1 has no batches. */
  async 'invalid-request'(context) {
    const probe = await context.start();
    probe.send({ jsonrpc: '2.0', id: 'x1' });
    const first = await probe.wait(
      (message) => message.id === 'x1' || message.id === null,
      'an error',
    );
    expect(
      first.error?.code === ERROR_CODE.INVALID_REQUEST,
      `A message with no method must give ${ERROR_CODE.INVALID_REQUEST}.`,
    );
    const other = await context.start();
    other.send([{ jsonrpc: '2.0', id: 'x2', method: 'ping' }]);
    const batch = await other.wait(
      (message) => message.id === null || message.id === 'x2',
      'an error',
    );
    expect(
      batch.error?.code === ERROR_CODE.INVALID_REQUEST,
      `A batch must give ${ERROR_CODE.INVALID_REQUEST}.`,
    );
  },

  /** A request with an unknown method is an error. */
  async 'unknown-method'(context) {
    const probe = await context.start();
    await probe.refused('future/method', {}, ERROR_CODE.METHOD_NOT_FOUND);
  },

  /** A notification never gets a response, and an unknown one changes nothing. */
  async 'unknown-notification'(context) {
    const probe = await context.start();
    const before = probe.messages.length;
    probe.notify('$/future', { any: 1 });
    probe.notify('future/notification', {});
    probe.notify('run/stop', { runId: 'no-such-run' });
    await probe.request('ping');
    expect(probe.messages.length === before + 1, 'The server answered a notification.');
  },

  /** A field that the server does not know is not an error. */
  async 'unknown-field'(context) {
    const probe = await context.open();
    const { error } = await probe.request('initialize', {
      ...initializeParams(context.token),
      future: { a: 1 },
    });
    expect(
      error === undefined,
      'The server refused a field that it does not know. It must ignore it.',
    );
  },

  /** Parameters that break the schema are an error. */
  async 'invalid-params'(context) {
    const probe = await context.start();
    await probe.refused('run/start', { runtime: 7 }, ERROR_CODE.INVALID_PARAMS);
  },

  /** `ping` works. */
  async ping(context) {
    const probe = await context.start();
    const { result } = await probe.request('ping');
    expect(result !== undefined, 'The result of ping must be {}.');
  },

  /** A runtime that the server does not have is an error. */
  async 'unknown-runtime'(context) {
    const probe = await context.start();
    await probe.refused(
      'run/start',
      { runtime: 'no-such-runtime', files: [{ name: 'main.x', code: '' }], entry: 'main.x' },
      ERROR_CODE.UNKNOWN_RUNTIME,
    );
  },

  /** A file name cannot leave the folder of the run, and the entry is one of the files. */
  async 'file-names'(context) {
    const probe = await context.start();
    const runtime = probe.info?.runtimes[0]?.id ?? '';
    for (const name of [
      '../main.ts',
      'a/../../main.ts',
      '/main.ts',
      'C:/main.ts',
      'a\\main.ts',
      '',
    ]) {
      await probe.refused(
        'run/start',
        { runtime, files: [{ name, code: '' }], entry: name },
        ERROR_CODE.INVALID_PARAMS,
      );
    }
    await probe.refused(
      'run/start',
      { runtime, files: [{ name: 'a.ts', code: '' }], entry: 'b.ts' },
      ERROR_CODE.INVALID_PARAMS,
    );
  },

  /** A source over the limit is an error. */
  async 'source-limit'(context) {
    const probe = await context.start();
    const limit = probe.info?.limits.sourceBytes ?? 0;
    if (limit > 4_000_000) {
      throw new SkipRule('The limit of the server is over 4 MB.');
    }
    const runtime = probe.info?.runtimes[0];
    const name = `main.${runtime?.languages[0] ?? 'ts'}`;
    await probe.refused(
      'run/start',
      { runtime: runtime?.id, files: [{ name, code: ' '.repeat(limit + 1) }], entry: name },
      ERROR_CODE.TOO_LARGE,
    );
  },

  /** The server computes the hash of a manifest again. Else a client can put its packages in the environment of another one. */
  async 'environment-hash'(context) {
    const probe = await context.start();
    await probe.refused(
      'environment/prepare',
      { hash: UNKNOWN_HASH, manifest: '{}' },
      ERROR_CODE.INVALID_PARAMS,
    );
  },

  /** A manifest is prepared, or the server refuses it with a clear error. */
  async 'environment-prepare'(context) {
    const probe = await context.start();
    const manifest = '{"private":true}';
    const hash = `sha256-${createHash('sha256').update(manifest).digest('hex')}`;
    const { error, result } = await probe.request('environment/prepare', { hash, manifest });
    expect(
      error === undefined || error.code === ERROR_CODE.UNKNOWN_ENVIRONMENT,
      `The error must be ${ERROR_CODE.UNKNOWN_ENVIRONMENT} when the server does not accept a manifest.`,
    );
    if (error === undefined) {
      expect((result as IPrepareResult).hash === hash, 'The result must have the same hash.');
    }
  },

  /** A run in an environment that is not prepared is an error. */
  async 'environment-unknown'(context) {
    const probe = await context.start();
    const { params } = programsFor(probe, context, 'server');
    await probe.refused(
      'run/start',
      { ...params('output'), environment: UNKNOWN_HASH },
      ERROR_CODE.UNKNOWN_ENVIRONMENT,
    );
  },

  /** The output is complete and in order, after the result and before the exit. */
  async output(context) {
    const probe = await context.start();
    const { params } = programsFor(probe, context, 'server');
    const { runId, module } = await probe.run(params('output'));
    expect(module === undefined, 'A "server" runtime must not return a module.');
    const exit = await probe.exit(runId);
    expect(
      exit.reason === 'exit' && exit.code === 0,
      `The run must end with the code 0, not ${exit.reason} ${exit.code}.`,
    );
    const output = probe.output(runId);
    expect(
      output.every((item, index) => item.seq === index),
      'The numbers of run/output must be 0, 1, 2 and so on.',
    );
    const text = (stream: string): string =>
      output
        .filter((item) => item.stream === stream)
        .map((item) => item.data)
        .join('');
    expect(
      text('stdout').replaceAll('\r\n', '\n') === OUTPUT_TEXT,
      'stdout is not complete, or a character was cut in two.',
    );
    expect(text('stderr').trim() === 'problem', 'stderr must have the line "problem".');
    const position = (match: (message: IRawMessage) => boolean): number =>
      probe.messages.findIndex(match);
    const started = position(
      (message) => (message.result as IRunStartResult | undefined)?.runId === runId,
    );
    const last = position((message) => message.method === 'run/exit');
    expect(
      started < position((message) => message.method === 'run/output'),
      'The result of run/start must come before the output.',
    );
    await delay(100);
    expect(
      probe.messages.findLastIndex((message) => message.method === 'run/output') < last,
      'run/exit must be the last message of the run.',
    );
  },

  /** The exit code reaches the client. */
  async 'exit-code'(context) {
    const probe = await context.start();
    const { runId } = await probe.run(programsFor(probe, context, 'server').params('exit'));
    const exit = await probe.exit(runId);
    expect(
      exit.reason === 'exit' && exit.code === 3,
      `The exit code must be 3, not ${exit.code} (${exit.reason}).`,
    );
  },

  /** A program reads the input of the client. */
  async stdin(context) {
    const probe = await context.start();
    if (probe.info?.stdin !== true) {
      throw new SkipRule('The server has no input.');
    }
    const { runId } = await probe.run(programsFor(probe, context, 'server').params('echo'));
    probe.notify('run/stdin', { runId, data: 'one é\n' });
    probe.notify('run/stdin', { runId, data: 'two\n', end: true });
    const exit = await probe.exit(runId);
    const text = probe
      .output(runId)
      .map((item) => item.data)
      .join('');
    expect(
      exit.reason === 'exit' && text === 'one é\ntwo\n',
      `The program must get the input. It printed ${JSON.stringify(text)}.`,
    );
  },

  /** `run/stop` ends a run. */
  async stop(context) {
    const probe = await context.start();
    const { runId } = await probe.run(programsFor(probe, context, 'server').params('loop'));
    await probe.wait((message) => message.method === 'run/output', 'the first output');
    probe.notify('run/stop', { runId });
    const exit = await probe.exit(runId);
    expect(exit.reason === 'stopped', `The reason must be "stopped", not "${exit.reason}".`);
    probe.notify('run/stop', { runId });
    await probe.request('ping');
    expect(
      probe.messages.filter((message) => message.method === 'run/exit').length === 1,
      'A run must end one time.',
    );
  },

  /** A client cannot touch the runs of another client. */
  async isolation(context) {
    const [owner, other] = await Promise.all([context.start(), context.start()]);
    const { runId } = await owner.run(programsFor(owner, context, 'server').params('loop'));
    other.notify('run/stop', { runId });
    other.notify('run/stdin', { runId, end: true });
    await other.request('ping');
    await delay(300);
    expect(
      !owner.messages.some((message) => message.method === 'run/exit'),
      'A client ended the run of another client.',
    );
    expect(
      !other.messages.some((message) => message.method === 'run/output'),
      'A client got the output of another client.',
    );
    owner.notify('run/stop', { runId });
    await owner.exit(runId);
  },

  /** A run ends after the time that the client asks for. */
  async timeout(context) {
    const probe = await context.start();
    const { runId } = await probe.run({
      ...programsFor(probe, context, 'server').params('loop'),
      timeoutMs: 500,
    });
    const exit = await probe.exit(runId);
    expect(exit.reason === 'timeout', `The reason must be "timeout", not "${exit.reason}".`);
  },

  /** A run ends when its output is over the limit. */
  async 'output-limit'(context) {
    const probe = await context.start();
    const limit = probe.info?.limits.outputBytes ?? 0;
    if (limit > 8_000_000) {
      throw new SkipRule('The limit of the server is over 8 MB.');
    }
    const { runId } = await probe.run(programsFor(probe, context, 'server').params('flood'));
    const exit = await probe.exit(runId);
    expect(
      exit.reason === 'output-limit',
      `The reason must be "output-limit", not "${exit.reason}".`,
    );
    const size = Buffer.byteLength(
      probe
        .output(runId)
        .map((item) => item.data)
        .join(''),
    );
    expect(size <= limit, `The server sent ${size} bytes. The limit is ${limit}.`);
  },

  /** Too many runs at the same time are an error, and a run that ends makes room. */
  async 'run-limit'(context) {
    const probe = await context.start();
    const limit = probe.info?.limits.runs ?? 0;
    if (limit > 8) {
      throw new SkipRule('The limit of the server is over 8 runs.');
    }
    const params = programsFor(probe, context, 'server').params('loop');
    const runs: string[] = [];
    for (let index = 0; index < limit; index += 1) {
      runs.push((await probe.run(params)).runId);
    }
    await probe.refused('run/start', params, ERROR_CODE.RATE_LIMITED);
    for (const runId of runs) {
      probe.notify('run/stop', { runId });
      await probe.exit(runId);
    }
    const { runId } = await probe.run(params);
    probe.notify('run/stop', { runId });
    await probe.exit(runId);
  },

  /** A source that does not compile is an error with the problems. */
  async 'compile-error'(context) {
    const probe = await context.start();
    const { params } = programsFor(probe, context, 'server');
    const error = await probe.refused('run/start', params('broken'), ERROR_CODE.COMPILE_FAILED);
    expect((error.data?.diagnostics?.length ?? 0) > 0, 'data.diagnostics must have the problems.');
  },

  /** A canceled request gets one response: an error, or the result when it was ready already. */
  async cancel(context) {
    const probe = await context.start();
    const { params } = programsFor(probe, context, 'server');
    const id = probe.post('run/start', params('loop'));
    probe.notify('$/cancelRequest', { id });
    const { error, result } = await probe.wait(
      (message) => message.id === id,
      'the response of the canceled request',
    );
    if (error === undefined) {
      const { runId } = result as IRunStartResult;
      probe.notify('run/stop', { runId });
      await probe.exit(runId);
    } else {
      expect(
        error.code === ERROR_CODE.CANCELLED,
        `The code must be ${ERROR_CODE.CANCELLED}, not ${error.code}.`,
      );
      await delay(200);
      expect(
        !probe.messages.some((message) => message.method?.startsWith('run/') === true),
        'A canceled run started.',
      );
    }
    expect(
      probe.messages.filter((message) => message.id === id).length === 1,
      'The request got two responses.',
    );
  },

  /** A `web` runtime returns one module for the page, and nothing runs on the server. */
  async web(context) {
    const probe = await context.start();
    const { params } = programsFor(probe, context, 'web');
    const { module } = await probe.run(params('loop'));
    expect(
      module !== undefined && module.code.includes('ready'),
      'The result must have the compiled module.',
    );
    expect(
      !/^\s*import\b[^(]/m.test(module.code),
      'The module must have no imports: the page has no packages.',
    );
    await delay(100);
    expect(
      !probe.messages.some((message) => message.method?.startsWith('run/') === true),
      'A "web" run must send no other message.',
    );
  },
};

/**
 * @summary The names of the rules, in the order of the runner.
 * @type {readonly string[]}
 * @public
 */
export const CONFORMANCE_RULES: readonly string[] = Object.keys(RULES);

/**
 * @summary Checks a server against the protocol.
 *
 * @description
 * Each rule uses its own channels, so one failure does not change another rule. The rules
 * start a few programs, and end every one of them.
 *
 * @example
 * Example 1: Every rule on both transports
 * ```ts
 * const results = await runConformance({ url: 'ws://127.0.0.1:4280/' });
 * process.exitCode = results.some((result) => result.status === 'fail') ? 1 : 0;
 * ```
 *
 * @example
 * Example 2: Two rules on WebSocket
 * ```ts
 * await runConformance({ url, transports: ['websocket'], rules: ['output', 'stop'] });
 * ```
 *
 * @example
 * Example 3: A server for another language
 * ```ts
 * await runConformance({ url, programs: { py: { output, exit, echo, loop, flood, broken } } });
 * ```
 *
 * @param {IConformanceOptions} options The address and the options.
 * @returns {Promise<IConformanceResult[]>} One result for each rule and transport.
 *
 * @throws {RangeError} When `rules` has a name that is not a rule.
 *
 * @public
 */
export async function runConformance(options: IConformanceOptions): Promise<IConformanceResult[]> {
  const names = options.rules ?? CONFORMANCE_RULES;
  const unknown = names.find((name) => !Object.hasOwn(RULES, name));
  if (unknown !== undefined) {
    throw new RangeError(`"${unknown}" is not a rule. The rules: ${CONFORMANCE_RULES.join(', ')}.`);
  }
  const timeoutMs = options.timeoutMs ?? 10_000;

  const check = async (rule: string, transport: TRunnerTransport): Promise<IConformanceResult> => {
    const probes: Probe[] = [];
    const open = async (origin?: string): Promise<Probe> => {
      const probe = new Probe(timeoutMs);
      await probe.connect(options.url, transport, origin);
      probes.push(probe);
      return probe;
    };
    const context: IRuleContext = {
      open,
      async start() {
        const probe = await open();
        const { result, error } = await probe.request(
          'initialize',
          initializeParams(options.token),
        );
        expect(
          error === undefined,
          `initialize gave the error ${error?.code} (${error?.message}).`,
        );
        expect(probe.problems.length === 0, probe.problems.join(' '));
        probe.info = result as IInitializeResult;
        return probe;
      },
      token: options.token,
      programs: { ...CONFORMANCE_PROGRAMS, ...options.programs },
    };
    try {
      await RULES[rule]?.(context);
      const problems = probes.flatMap((probe) => probe.problems);
      expect(problems.length === 0, problems.join(' '));
      return { rule, transport, status: 'pass' };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return { rule, transport, status: error instanceof SkipRule ? 'skip' : 'fail', detail };
    } finally {
      for (const probe of probes) {
        probe.close();
      }
    }
  };

  const queue = (options.transports ?? ['websocket', 'http']).flatMap((transport) =>
    names.map((rule) => ({ rule, transport })),
  );
  const results = new Array<IConformanceResult>(queue.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    for (let index = next++; index < queue.length; index = next++) {
      const item = queue[index];
      if (item !== undefined) {
        results[index] = await check(item.rule, item.transport);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, options.jobs ?? 3) }, worker));
  return results;
}
