/**
 * @fileoverview
 * @summary The helpers of the rules.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { PROTOCOL_VERSION } from '../messages/index.ts';
import type { IRuntime } from '../messages/messages.types.ts';
import type { Probe } from '../probe/probe.ts';
import { SkipRule } from './rules.error.ts';
import type { IProgramSet, IRuleContext } from './rules.types.ts';

/**
 * @summary Returns the parameters of `initialize`.
 * @param {string | undefined} token The token.
 * @returns {Readonly<Record<string, unknown>>} The parameters.
 */
export function initializeParams(token: string | undefined): Readonly<Record<string, unknown>> {
  return {
    protocolVersion: PROTOCOL_VERSION,
    client: { name: 'tsdocurator-conformance', version: '1' },
    ...(token === undefined ? {} : { token }),
  };
}

/**
 * @summary Finds a runtime that the conformance runner has programs for.
 * @param {Probe} probe The client, after `initialize`.
 * @param {IRuleContext} context The context.
 * @param {IRuntime['kind']} kind The kind of the runtime.
 * @returns {IProgramSet} The runtime and its programs.
 * @throws {SkipRule} When there is none.
 */
export function programsFor(
  probe: Probe,
  context: IRuleContext,
  kind: IRuntime['kind'],
): IProgramSet {
  for (const runtime of probe.info?.runtimes ?? []) {
    const language = runtime.languages.find((name) => context.programs[name] !== undefined);
    const programs = language === undefined ? undefined : context.programs[language];
    if (runtime.kind === kind && programs !== undefined) {
      return {
        runtime,
        params: (program) => ({
          runtime: runtime.id,
          files: [{ name: `main.${language}`, code: programs[program] }],
          entry: `main.${language}`,
        }),
      };
    }
  }
  throw new SkipRule(
    `The server has no "${kind}" runtime that the conformance runner has programs for.`,
  );
}
