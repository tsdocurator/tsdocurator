/**
 * @fileoverview
 * @summary The types of the programs.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { TExitReason, TOutputStream } from '@tsdocurator/runner-protocol';

/**
 * @summary The end of a program.
 * @public
 */
export interface IProgramExit {
  /** Why it ended. */
  readonly reason: TExitReason;
  /** The exit code, when the program ended by itself. */
  readonly code?: number;
  /** The time of the run, in milliseconds. */
  readonly durationMs: number;
  /** What went wrong, when the program did not start. */
  readonly message?: string;
}

/**
 * @summary The options of {@linkcode startProgram}.
 * @public
 */
export interface IProgramOptions {
  /** The code of one ES module. */
  readonly code: string;
  /** The longest time, in milliseconds. */
  readonly timeoutMs: number;
  /** The largest output over both streams, in bytes. */
  readonly outputBytes: number;
  /** The largest heap, in megabytes. */
  readonly memoryMb: number;
  /** Gets each piece of the output, with no character cut in two. */
  readonly onOutput: (stream: TOutputStream, text: string) => void;
}

/**
 * @summary A running program.
 * @public
 */
export interface IProgram {
  /** Adds input. */
  readonly write: (text: string) => void;
  /** Ends the input. */
  readonly end: () => void;
  /** Ends the program with the reason `stopped`. */
  readonly stop: () => void;
  /** The end of the program, after its last output. */
  readonly done: Promise<IProgramExit>;
}

/**
 * @summary A text that is not for the client, and what the client gets in its place.
 */
export interface IHiddenText {
  /** The text to find. */
  readonly find: string;
  /** The text to show. */
  readonly show: string;
}
