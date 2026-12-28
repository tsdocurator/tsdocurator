/**
 * @fileoverview
 * @summary The types of the client of the conformance runner.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IRpcError, TRequestId } from '../messages/messages.types.ts';

/**
 * @summary A message of the server, as JSON.
 */
export interface IRawMessage {
  /** The id of a response or a request. */
  readonly id?: TRequestId | null;
  /** The method of a request or a notification. */
  readonly method?: string;
  /** The parameters. */
  readonly params?: unknown;
  /** The result of a response. */
  readonly result?: unknown;
  /** The error of a response. */
  readonly error?: IRpcError;
}
