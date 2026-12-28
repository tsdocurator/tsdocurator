/**
 * @fileoverview
 * @summary The types of the conformance runner.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { TRunnerTransport } from '../channel/channel.types.ts';
import type { IConformancePrograms } from '../programs/programs.types.ts';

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
