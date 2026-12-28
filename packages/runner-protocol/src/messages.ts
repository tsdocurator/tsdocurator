/**
 * @fileoverview
 * @summary The messages of the tsdocurator Runner Protocol, version 1.
 * @description
 * A page of the site sends the source of an example to a server, and the server compiles and
 * runs it (P-017, P-032). Every message is JSON-RPC 2.0. The JSON Schema in
 * `schema/messages.schema.json` is made from the types of this file, so a server in any
 * language can check its messages.
 *
 * ```text
 *   client                                    server
 *     | initialize ------------------------->  |   version, client, token
 *     | <------------------------------ result |   runtimes, limits, environments
 *     | environment/prepare (optional) ----->  |   manifest and its hash
 *     | <------------------------------ result |
 *     | run/start -------------------------->  |   files, entry, runtime
 *     | <------------------------------ result |   runId, and the module for "web"
 *     | <-------------------------- run/output |   stdout and stderr, in order
 *     | run/stdin -------------------------->  |
 *     | <---------------------------- run/exit |   reason, code, duration
 * ```
 *
 * A receiver ignores a field that it does not know, so a later version can add fields.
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
export const ERROR_CODE = {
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
} as const;

/**
 * @summary The id of a request. A response has the same id.
 * @public
 */
export type TRequestId = string | number;

/**
 * @summary Where the program runs: on the server, or in the page of the reader.
 * @public
 */
export type TRuntimeKind = 'server' | 'web';

/**
 * @summary The stream of an output message.
 * @public
 */
export type TOutputStream = 'stdout' | 'stderr';

/**
 * @summary Why a run ended.
 * @description
 * `exit`: the program ended by itself. `stopped`: the client sent `run/stop`. `timeout` and
 * `output-limit`: the server ended it. `failed`: the server could not start it.
 * @public
 */
export type TExitReason = 'exit' | 'stopped' | 'timeout' | 'output-limit' | 'failed';

/**
 * @summary The name and the version of a client or a server.
 * @public
 */
export interface IPeerInfo {
  /** The name, for example `tsdocurator-site`. */
  readonly name: string;
  /** The version of the client or the server. */
  readonly version: string;
}

/**
 * @summary One runtime of a server.
 * @public
 */
export interface IRuntime {
  /** The id, for example `node` or `web`. It is the `runtime` of `run/start`. */
  readonly id: string;
  /** Where the program runs. */
  readonly kind: TRuntimeKind;
  /** The version for the reader, for example `24.16.0`. */
  readonly version: string;
  /** The languages of the source files, by file extension, for example `["ts", "js"]`. */
  readonly languages: readonly string[];
}

/**
 * @summary The limits of a server for each client.
 * @public
 */
export interface ILimits {
  /**
   * The longest time of a run. `run/start` can ask for less.
   * @minimum 1
   */
  readonly timeoutMs: number;
  /**
   * The largest output of a run, in bytes of UTF-8, over both streams.
   * @minimum 1
   */
  readonly outputBytes: number;
  /**
   * The largest source of a run, in bytes of UTF-8, over all files.
   * @minimum 1
   */
  readonly sourceBytes: number;
  /**
   * The number of runs at the same time for one client.
   * @minimum 1
   */
  readonly runs: number;
}

/**
 * @summary The parameters of `initialize`.
 * @public
 */
export interface IInitializeParams {
  /**
   * The version that the client speaks.
   * @asType integer
   */
  readonly protocolVersion: number;
  /** The client. */
  readonly client: IPeerInfo;
  /** The token of the reader, when the server needs one. It is never in an address. */
  readonly token?: string;
}

/**
 * @summary The result of `initialize`.
 * @public
 */
export interface IInitializeResult {
  /**
   * The version that the server speaks with this client.
   * @asType integer
   */
  readonly protocolVersion: number;
  /** The server. */
  readonly server: IPeerInfo;
  /** The runtimes, the preferred one first. */
  readonly runtimes: readonly IRuntime[];
  /** The limits. */
  readonly limits: ILimits;
  /** Whether a program can read input from `run/stdin`. */
  readonly stdin: boolean;
  /** The hashes of the environments that are ready, so the client does not have to prepare them. */
  readonly environments: readonly TEnvironmentHash[];
}

/**
 * @summary The hash of an environment: `sha256-` and the hexadecimal SHA-256 of the bytes of the manifest in UTF-8.
 * @pattern ^sha256-[0-9a-f]{64}$
 * @public
 */
export type TEnvironmentHash = string;

/**
 * @summary The parameters of `environment/prepare`.
 * @public
 */
export interface IPrepareParams {
  /** The hash of `manifest`. The server computes it again and refuses another value. */
  readonly hash: TEnvironmentHash;
  /** The text of the `package.json`, or of the manifest of another language. It is text, so that every language gets the same hash. */
  readonly manifest: string;
}

/**
 * @summary The result of `environment/prepare`.
 * @public
 */
export interface IPrepareResult {
  /** The hash, for `run/start`. */
  readonly hash: TEnvironmentHash;
  /** Whether the environment was ready before the request. */
  readonly cached: boolean;
}

/**
 * @summary One source file of a run.
 * @public
 */
export interface ISourceFile {
  /** The name, such as `main.ts` or `lib/queue.ts`: a relative path with `/`, with no `..` and no drive. */
  readonly name: string;
  /** The text. */
  readonly code: string;
}

/**
 * @summary The parameters of `run/start`.
 * @public
 */
export interface IRunStartParams {
  /** The id of a runtime of the server. */
  readonly runtime: string;
  /**
   * The source files.
   * @minItems 1
   */
  readonly files: readonly ISourceFile[];
  /** The name of the file to run. */
  readonly entry: string;
  /** The hash of a prepared environment. With none, the server uses its own packages. */
  readonly environment?: TEnvironmentHash;
  /**
   * The longest time of this run. The server uses its own limit when this is larger.
   * @minimum 1
   */
  readonly timeoutMs?: number;
}

/**
 * @summary The compiled program for a runtime of the kind `web`.
 * @public
 */
export interface IWebModule {
  /** One ES module with no imports. The page runs it in a sandboxed frame. */
  readonly code: string;
}

/**
 * @summary The result of `run/start`.
 * @description
 * For a `server` runtime, `run/output` and `run/exit` follow. For a `web` runtime, `module`
 * is there and the run ends for the server: no other message follows.
 * @public
 */
export interface IRunStartResult {
  /** The id of the run. It is unique for the server and hard to guess. */
  readonly runId: string;
  /** The compiled program, only for a `web` runtime. */
  readonly module?: IWebModule;
}

/**
 * @summary The parameters of `run/stdin`: input for a program.
 * @public
 */
export interface IRunStdinParams {
  /** The run. */
  readonly runId: string;
  /** The text to add. */
  readonly data?: string;
  /** Ends the input. */
  readonly end?: boolean;
}

/**
 * @summary The parameters of `run/stop`.
 * @public
 */
export interface IRunStopParams {
  /** The run. The server ignores a run that ended. */
  readonly runId: string;
}

/**
 * @summary The parameters of `run/output`.
 * @public
 */
export interface IRunOutputParams {
  /** The run. */
  readonly runId: string;
  /**
   * The number of the message: 0 for the first, then one more for each, over both streams.
   * @minimum 0
   * @asType integer
   */
  readonly seq: number;
  /** The stream. */
  readonly stream: TOutputStream;
  /** The text. The server does not cut a character in two. */
  readonly data: string;
}

/**
 * @summary The parameters of `run/exit`: the last message of a run.
 * @public
 */
export interface IRunExitParams {
  /** The run. */
  readonly runId: string;
  /** Why the run ended. */
  readonly reason: TExitReason;
  /**
   * The exit code, when `reason` is `exit` and the program has one.
   * @asType integer
   */
  readonly code?: number;
  /**
   * The time of the run, with no compile time.
   * @minimum 0
   */
  readonly durationMs: number;
  /** What went wrong, when `reason` is `failed`. */
  readonly message?: string;
}

/**
 * @summary The parameters of `$/cancelRequest`.
 * @public
 */
export interface ICancelParams {
  /** The id of a request with no response yet. The server still answers it. */
  readonly id: TRequestId;
}

/**
 * @summary One problem in the source of a run.
 * @public
 */
export interface IDiagnostic {
  /** The problem. */
  readonly message: string;
  /** The name of the source file. */
  readonly file?: string;
  /**
   * The line, from 1.
   * @minimum 1
   * @asType integer
   */
  readonly line?: number;
  /**
   * The column, from 1.
   * @minimum 1
   * @asType integer
   */
  readonly column?: number;
}

/**
 * @summary The details of an error. Each code uses the fields that it needs.
 * @public
 */
export interface IErrorData {
  /** The problems of the source, for `COMPILE_FAILED`. */
  readonly diagnostics?: readonly IDiagnostic[];
  /** The versions of the server, for `UNSUPPORTED_VERSION`. */
  readonly supported?: readonly number[];
  /**
   * When to try again, for `RATE_LIMITED`.
   * @minimum 0
   */
  readonly retryAfterMs?: number;
}

/**
 * @summary An error of JSON-RPC 2.0.
 * @public
 */
export interface IRpcError {
  /**
   * The code, one of `ERROR_CODE`.
   * @asType integer
   */
  readonly code: number;
  /** One sentence for a person. */
  readonly message: string;
  /** The details. */
  readonly data?: IErrorData;
}

/**
 * @summary The first request of a client. The result is an {@linkcode IInitializeResult}.
 * @public
 */
export interface IInitializeRequest {
  /** The version of JSON-RPC. */
  readonly jsonrpc: '2.0';
  /** The id. The response has the same. */
  readonly id: TRequestId;
  /** The method. */
  readonly method: 'initialize';
  /** The parameters. */
  readonly params: IInitializeParams;
}

/**
 * @summary Asks the server to install an environment. The result is an {@linkcode IPrepareResult}.
 * @public
 */
export interface IPrepareRequest {
  /** The version of JSON-RPC. */
  readonly jsonrpc: '2.0';
  /** The id. The response has the same. */
  readonly id: TRequestId;
  /** The method. */
  readonly method: 'environment/prepare';
  /** The parameters. */
  readonly params: IPrepareParams;
}

/**
 * @summary Compiles and starts a program. The result is an {@linkcode IRunStartResult}.
 * @public
 */
export interface IRunStartRequest {
  /** The version of JSON-RPC. */
  readonly jsonrpc: '2.0';
  /** The id. The response has the same. */
  readonly id: TRequestId;
  /** The method. */
  readonly method: 'run/start';
  /** The parameters. */
  readonly params: IRunStartParams;
}

/**
 * @summary Gives input to a running program.
 * @public
 */
export interface IRunStdinNotification {
  /** The version of JSON-RPC. */
  readonly jsonrpc: '2.0';
  /** The method. */
  readonly method: 'run/stdin';
  /** The parameters. */
  readonly params: IRunStdinParams;
}

/**
 * @summary Ends a run.
 * @public
 */
export interface IRunStopNotification {
  /** The version of JSON-RPC. */
  readonly jsonrpc: '2.0';
  /** The method. */
  readonly method: 'run/stop';
  /** The parameters. */
  readonly params: IRunStopParams;
}

/**
 * @summary Cancels a request that has no response yet.
 * @public
 */
export interface ICancelNotification {
  /** The version of JSON-RPC. */
  readonly jsonrpc: '2.0';
  /** The method. */
  readonly method: '$/cancelRequest';
  /** The parameters. */
  readonly params: ICancelParams;
}

/**
 * @summary A piece of the output of a run.
 * @public
 */
export interface IRunOutputNotification {
  /** The version of JSON-RPC. */
  readonly jsonrpc: '2.0';
  /** The method. */
  readonly method: 'run/output';
  /** The parameters. */
  readonly params: IRunOutputParams;
}

/**
 * @summary The end of a run.
 * @public
 */
export interface IRunExitNotification {
  /** The version of JSON-RPC. */
  readonly jsonrpc: '2.0';
  /** The method. */
  readonly method: 'run/exit';
  /** The parameters. */
  readonly params: IRunExitParams;
}

/**
 * @summary A check that the other side is there. Both sides can send it, and the result is `{}`.
 * @public
 */
export interface IPingRequest {
  /** The version of JSON-RPC. */
  readonly jsonrpc: '2.0';
  /** The id. */
  readonly id: TRequestId;
  /** The method. */
  readonly method: 'ping';
}

/**
 * @summary A response with a result. The method of its request says which result it has.
 * @public
 */
export interface IResultResponse {
  /** The version of JSON-RPC. */
  readonly jsonrpc: '2.0';
  /** The id of the request. */
  readonly id: TRequestId;
  /** The result. */
  readonly result: Readonly<Record<string, unknown>>;
}

/**
 * @summary A response with an error.
 * @public
 */
export interface IErrorResponse {
  /** The version of JSON-RPC. */
  readonly jsonrpc: '2.0';
  /** The id of the request, or `null` when the server could not read it. */
  readonly id: TRequestId | null;
  /** The error. */
  readonly error: IRpcError;
}

/**
 * @summary A message from the client to the server.
 * @public
 */
export type TClientMessage =
  | IInitializeRequest
  | IPrepareRequest
  | IRunStartRequest
  | IPingRequest
  | IRunStdinNotification
  | IRunStopNotification
  | ICancelNotification
  | IResultResponse;

/**
 * @summary A message from the server to the client.
 * @public
 */
export type TServerMessage =
  IRunOutputNotification | IRunExitNotification | IPingRequest | IResultResponse | IErrorResponse;
