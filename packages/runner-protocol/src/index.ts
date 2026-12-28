/**
 * @fileoverview
 * @summary The tsdocurator Runner Protocol: messages, checks, channels and the conformance runner.
 * @description
 * The package has no server. The reference server is `@tsdocurator/runner`.
 *
 * ```text
 *   messages/      the types, the version and the error codes
 *   validate/      the checks against schema/messages.schema.json
 *   channel/       WebSocket, and HTTP with server-sent events
 *   conformance/   the rules that a server must keep
 *   programs/      the programs that the rules run
 *   environment/   the hash of a package.json
 *   sandbox/       the page that runs `web` examples on an origin of its own
 * ```
 *
 * @example
 * Check your own server
 * ```ts
 * import { runConformance } from '@tsdocurator/runner-protocol';
 *
 * const results = await runConformance({ url: 'wss://run.example.com/' });
 * console.table(results);
 * ```
 * @author MathAid
 */

export {
  ChannelError,
  openChannel,
  transportUrl,
  type IChannel,
  type IChannelOptions,
  type TChannelErrorCode,
  type TRunnerTransport,
} from './channel/index.ts';
export {
  CONFORMANCE_RULES,
  runConformance,
  type IConformanceOptions,
  type IConformanceResult,
} from './conformance/index.ts';
export { environmentHash, manifestText } from './environment/index.ts';
export {
  ERROR_CODE,
  EXIT_REASON,
  JSONRPC_VERSION,
  METHOD,
  PROTOCOL_VERSION,
  RUNTIME_KIND,
  type TClientMessage,
  type TEnvironmentHash,
  type TExitReason,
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
  type TOutputStream,
  type TRequestId,
  type TRuntimeKind,
  type TServerMessage,
} from './messages/index.ts';
export { CONFORMANCE_PROGRAMS, OUTPUT_TEXT, type IConformancePrograms } from './programs/index.ts';
export { sandboxPage, sandboxScripts } from './sandbox/index.ts';
export { PARAMS_DEFINITION, RESULT_DEFINITION, schemaProblems } from './validate/index.ts';
