/**
 * @fileoverview
 * @summary The constants of the messages.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The version of the protocol. It changes only when an old client or server cannot work any more.
 * @type {number}
 * @public
 */
export const PROTOCOL_VERSION = 1;

/**
 * @summary The error codes: those of JSON-RPC 2.0, those that the Language Server Protocol also uses, and those of this protocol.
 * @type {Readonly<Record<string, number>>}
 * @public
 */
export const ERROR_CODE = Object.freeze({
  /** The message is not JSON. */
  PARSE_ERROR: -32700,
  /** The message is JSON, but not a JSON-RPC 2.0 message. */
  INVALID_REQUEST: -32600,
  /** The server has no such method. */
  METHOD_NOT_FOUND: -32601,
  /** The parameters do not match the schema, a file name leaves its folder, or a hash is wrong. */
  INVALID_PARAMS: -32602,
  /** The server failed. */
  INTERNAL_ERROR: -32603,
  /** The token is missing or wrong. */
  UNAUTHORIZED: -32001,
  /** A request came before `initialize`. */
  NOT_INITIALIZED: -32002,
  /** The server does not speak this version. `data.supported` lists its versions. */
  UNSUPPORTED_VERSION: -32003,
  /** Too many runs or requests. `data.retryAfterMs` says when to try again, when the server knows. */
  RATE_LIMITED: -32004,
  /** The server does not have this runtime. */
  UNKNOWN_RUNTIME: -32005,
  /** The environment is not prepared, or the server does not accept it. */
  UNKNOWN_ENVIRONMENT: -32006,
  /** The environment could not be installed. */
  ENVIRONMENT_FAILED: -32007,
  /** The source does not compile. `data.diagnostics` has the problems. */
  COMPILE_FAILED: -32008,
  /** The source is larger than `limits.sourceBytes`. */
  TOO_LARGE: -32009,
  /** The client canceled the request with `$/cancelRequest`. */
  CANCELLED: -32800,
} as const);

/**
 * @summary The value of `jsonrpc` in each message.
 * @type {string}
 * @public
 */
export const JSONRPC_VERSION = '2.0';

/**
 * @summary The methods of the protocol, by name.
 * @description
 * A request, a notification and the rules of the conformance test use these names.
 *
 * @example
 * Ask a server if it is there
 * ```ts
 * socket.send(JSON.stringify({ jsonrpc: JSONRPC_VERSION, id: 1, method: METHOD.PING }));
 * ```
 * @public
 */
export const METHOD = Object.freeze({
  /** The first request. It has the version of the protocol and the token. */
  INITIALIZE: 'initialize',
  /** Makes an environment with packages. */
  PREPARE: 'environment/prepare',
  /** Starts a run. */
  RUN_START: 'run/start',
  /** Gives text to the program. A notification of the client. */
  RUN_STDIN: 'run/stdin',
  /** Stops a run. A notification of the client. */
  RUN_STOP: 'run/stop',
  /** A part of the output. A notification of the server. */
  RUN_OUTPUT: 'run/output',
  /** The end of a run. A notification of the server. */
  RUN_EXIT: 'run/exit',
  /** Cancels a request. A notification of the client. */
  CANCEL: '$/cancelRequest',
  /** Asks if the other side is there. */
  PING: 'ping',
} as const);

/**
 * @summary The places where a program runs, by name.
 * @description
 * The type {@linkcode TRuntimeKind} is a value of this list.
 *
 * @example
 * Find the runtimes of the page
 * ```ts
 * result.runtimes.filter(({ kind }) => kind === RUNTIME_KIND.WEB);
 * ```
 * @public
 */
export const RUNTIME_KIND = Object.freeze({
  /** On the server. */
  SERVER: 'server',
  /** In the page of the reader. */
  WEB: 'web',
} as const);

/**
 * @summary The reasons for the end of a run, by name.
 * @description
 * The type {@linkcode TExitReason} is a value of this list.
 *
 * @example
 * Tell if the program ended by itself
 * ```ts
 * const ended = params.reason === EXIT_REASON.EXIT;
 * ```
 * @public
 */
export const EXIT_REASON = Object.freeze({
  /** The program ended by itself. */
  EXIT: 'exit',
  /** The client sent `run/stop`. */
  STOPPED: 'stopped',
  /** The run was longer than the time limit, so the server ended it. */
  TIMEOUT: 'timeout',
  /** The output was larger than the limit, so the server ended the run. */
  OUTPUT_LIMIT: 'output-limit',
  /** The server could not start the program. */
  FAILED: 'failed',
} as const);
