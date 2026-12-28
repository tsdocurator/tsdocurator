/**
 * @fileoverview
 * @summary The types of `runner-client.js`, the client of the runner protocol that the playground uses.
 * @author MathAid
 */

import type {
  IErrorData,
  IInitializeResult,
  IRunExitParams,
  IRunStartParams,
  TOutputStream,
} from '@tsdocurator/runner-protocol';

/**
 * @summary What stopped a request or a run.
 * @public
 */
export type TRunnerProblem = 'unreachable' | 'lost' | 'refused';

/**
 * @summary A problem that the page shows to the reader.
 * @public
 */
export class RunnerClientError extends Error {
  /** What happened: no server, a connection that ended, or an error of the server. */
  readonly kind: TRunnerProblem;
  /** The error code of the protocol, for `refused`. */
  readonly code?: number;
  /** The details of the protocol. */
  readonly data: IErrorData;
  /** Makes the error. */
  constructor(kind: TRunnerProblem, message: string, code?: number, data?: IErrorData);
}

/**
 * @summary The parts of WebKrnl that the client needs.
 * @public
 */
export interface IWebkrnlParts {
  /** The kernel class of `@webkrnl/core`. */
  readonly Kernel: unknown;
  /** The factory of `@webkrnl/transport/realtime`. */
  readonly createRealtime: unknown;
  /** The id of the Realtime unit. */
  readonly REALTIME_ID: string;
}

/**
 * @summary The browser functions that the client uses. A test gives its own.
 * @public
 */
export interface IBrowserParts {
  /** Opens a WebSocket. */
  readonly WebSocket: unknown;
  /** Opens a stream of server-sent events. */
  readonly EventSource: unknown;
  /** Sends a request. */
  readonly fetch: unknown;
}

/**
 * @summary The options of {@linkcode createRunnerClient}.
 * @public
 */
export interface IRunnerClientOptions {
  /** The address of the server. */
  readonly url: string;
  /** Loads WebKrnl, at the first connection. */
  readonly webkrnl: () => Promise<IWebkrnlParts>;
  /** The browser functions. Default: those of the page. */
  readonly browser?: IBrowserParts;
  /** The time with no run after which the client leaves the server, in milliseconds. */
  readonly idleMs?: number;
}

/**
 * @summary What gets the output and the end of a run.
 * @public
 */
export interface IRunHandlers {
  /** Cancels a run that did not start. */
  readonly signal?: AbortSignal;
  /** Gets a piece of the output. */
  readonly onOutput: (stream: TOutputStream, text: string) => void;
  /** Gets the end of the run. */
  readonly onExit: (exit: IRunExitParams) => void;
  /** Gets the error when the connection ends during the run. */
  readonly onLost: (error: RunnerClientError) => void;
}

/**
 * @summary The compiled module of a run for the page.
 * @public
 */
export interface IStartedModule {
  /** The code: one ES module with no imports. */
  readonly code: string;
}

/**
 * @summary A run that started.
 * @public
 */
export interface IStartedRun {
  /** The id of the run. */
  readonly runId: string;
  /** The module, for a runtime that runs in the page. */
  readonly module?: IStartedModule;
  /** Stops the run on the server. */
  readonly stop: () => void;
}

/**
 * @summary A client of one server.
 * @public
 */
export interface IRunnerClient {
  /** Connects, and returns the runtimes and the limits of the server. */
  readonly connect: (connectMs?: number) => Promise<IInitializeResult>;
  /** Installs an environment, when the server does not have it. */
  readonly prepare: (
    hash: string,
    loadManifest: () => Promise<string>,
    onInstall?: () => void,
  ) => Promise<void>;
  /** Starts a run. */
  readonly start: (params: IRunStartParams, handlers: IRunHandlers) => Promise<IStartedRun>;
  /** Leaves the server, which ends the runs. */
  readonly close: () => Promise<void>;
}

/**
 * @summary Makes a client for one server. It does not connect before the first use.
 * @param {IRunnerClientOptions} options The options.
 * @returns {IRunnerClient} The client.
 * @public
 */
export function createRunnerClient(options: IRunnerClientOptions): IRunnerClient;
