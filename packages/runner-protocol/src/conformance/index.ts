/**
 * @fileoverview
 * @summary The conformance runner: checks a server against the runner protocol.
 * @description
 * The author of a server runs it, for example in CI. It opens plain channels, sends raw
 * messages and checks one promise of the protocol in each rule. It does not use the client of
 * the site, so a pass means that any client of the protocol works.
 *
 * ```text
 *   for each transport
 *     for each rule   open a channel --> send messages --> compare the answers
 *                     and check every message of the server against the schema
 * ```
 *
 * A rule is skipped when the server does not have the part that it checks, for example a
 * `web` runtime.
 *
 * @example
 * Check a server in a test
 * ```ts
 * const results = await runConformance({ url: 'ws://127.0.0.1:4280/' });
 * for (const result of results) console.log(result.status, result.transport, result.rule, result.detail ?? '');
 * ```
 * @author MathAid
 */

export { CONFORMANCE_RULES, runConformance } from './conformance.ts';
export type { IConformanceOptions, IConformanceResult } from './conformance.types.ts';
