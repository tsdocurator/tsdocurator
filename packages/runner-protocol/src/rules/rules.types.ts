/**
 * @fileoverview
 * @summary The types of the rules.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IRunStartParams, IRuntime } from '../messages/messages.types.ts';
import type { Probe } from '../probe/probe.ts';
import type { IConformancePrograms } from '../programs/programs.types.ts';

/**
 * @summary Everything that a rule needs.
 */
export interface IRuleContext {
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
 * @summary A runtime of the server, with the programs for one of its languages.
 */
export interface IProgramSet {
  /** The runtime. */
  readonly runtime: IRuntime;
  /** The parameters of `run/start` for one program. */
  readonly params: (program: keyof IConformancePrograms) => IRunStartParams;
}
