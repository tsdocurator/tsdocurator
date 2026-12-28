/**
 * @fileoverview
 * @summary A client for the conformance runner: it sends raw messages, and checks each message of the server against the schema.
 * @description
 * The client of the site corrects and hides many problems of a server. This one does not. It keeps
 * each message that arrives, so a rule can look at the order and at the messages that must not be
 * there. The module is internal: `runConformance` is the public function.
 *
 * ```text
 *   rule --> request, refused, run, wait --> channel --> server
 *   rule <-- messages, problems <-- schema <-- channel <-- server
 * ```
 * @author MathAid
 */

export { Probe } from './probe.ts';
export { ProbeError } from './probe.error.ts';
export type { IRawMessage } from './probe.types.ts';
export { expect } from './probe.utils.ts';
