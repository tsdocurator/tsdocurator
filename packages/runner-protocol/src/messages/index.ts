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

export {
  ERROR_CODE,
  EXIT_REASON,
  JSONRPC_VERSION,
  METHOD,
  PROTOCOL_VERSION,
  RUNTIME_KIND,
} from './messages.const.ts';
export type {
  ICancelNotification,
  ICancelParams,
  IDiagnostic,
  IErrorData,
  IErrorResponse,
  IInitializeParams,
  IInitializeRequest,
  IInitializeResult,
  ILimits,
  IPeerInfo,
  IPingRequest,
  IPrepareParams,
  IPrepareRequest,
  IPrepareResult,
  IResultResponse,
  IRpcError,
  IRunExitNotification,
  IRunExitParams,
  IRunOutputNotification,
  IRunOutputParams,
  IRunStartParams,
  IRunStartRequest,
  IRunStartResult,
  IRunStdinNotification,
  IRunStdinParams,
  IRunStopNotification,
  IRunStopParams,
  IRuntime,
  ISourceFile,
  IWebModule,
  TClientMessage,
  TEnvironmentHash,
  TExitReason,
  TOutputStream,
  TRequestId,
  TRuntimeKind,
  TServerMessage,
} from './messages.types.ts';
