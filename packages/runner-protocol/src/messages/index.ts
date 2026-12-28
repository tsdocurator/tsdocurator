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
  PROTOCOL_VERSION,
  type ICancelNotification,
  type ICancelParams,
  type IDiagnostic,
  type IErrorData,
  type IErrorResponse,
  type IInitializeParams,
  type IInitializeRequest,
  type IInitializeResult,
  type ILimits,
  type IPeerInfo,
  type IPingRequest,
  type IPrepareParams,
  type IPrepareRequest,
  type IPrepareResult,
  type IResultResponse,
  type IRpcError,
  type IRunExitNotification,
  type IRunExitParams,
  type IRunOutputNotification,
  type IRunOutputParams,
  type IRunStartParams,
  type IRunStartRequest,
  type IRunStartResult,
  type IRunStdinNotification,
  type IRunStdinParams,
  type IRunStopNotification,
  type IRunStopParams,
  type IRuntime,
  type ISourceFile,
  type IWebModule,
  type TClientMessage,
  type TEnvironmentHash,
  type TExitReason,
  type TOutputStream,
  type TRequestId,
  type TRuntimeKind,
  type TServerMessage,
} from './messages.ts';
