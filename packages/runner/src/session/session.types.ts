/**
 * @fileoverview
 * @summary The types of a session.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { ILimits, IRuntime } from '@tsdocurator/runner-protocol';

import type { IPackageSources } from '../compile/compile.types.ts';
import type { IEnvironments } from '../environments/environments.types.ts';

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
