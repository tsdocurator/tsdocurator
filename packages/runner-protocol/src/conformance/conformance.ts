/**
 * @fileoverview
 * @summary The conformance runner: checks a server against the runner protocol.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type { TRunnerTransport } from '../channel/channel.types.ts';
import { METHOD } from '../messages/messages.const.ts';
import type { IInitializeResult } from '../messages/messages.types.ts';
import { expect, Probe } from '../probe/index.ts';
import { CONFORMANCE_PROGRAMS } from '../programs/index.ts';
import { initializeParams, RULES, SkipRule } from '../rules/index.ts';
import type { IRuleContext } from '../rules/rules.types.ts';
import type { IConformanceOptions, IConformanceResult } from './conformance.types.ts';

/**
 * @summary The names of the rules, in the order of the runner.
 * @type {readonly string[]}
 * @public
 */
export const CONFORMANCE_RULES: readonly string[] = Object.freeze(Object.keys(RULES));

/**
 * @summary Checks a server against the protocol.
 *
 * @description
 * Each rule uses its own channels, so one failure does not change another rule. The rules
 * start a few programs, and end every one of them.
 *
 * @example
 * Example 1: Every rule on both transports
 * ```ts
 * const results = await runConformance({ url: 'ws://127.0.0.1:4280/' });
 * process.exitCode = results.some((result) => result.status === 'fail') ? 1 : 0;
 * ```
 *
 * @example
 * Example 2: Two rules on WebSocket
 * ```ts
 * await runConformance({ url, transports: ['websocket'], rules: ['output', 'stop'] });
 * ```
 *
 * @example
 * Example 3: A server for another language
 * ```ts
 * await runConformance({ url, programs: { py: { output, exit, echo, loop, flood, broken } } });
 * ```
 *
 * @param {IConformanceOptions} options The address and the options.
 * @returns {Promise<IConformanceResult[]>} One result for each rule and transport.
 *
 * @throws {RangeError} When `rules` has a name that is not a rule.
 *
 * @public
 */
export async function runConformance(options: IConformanceOptions): Promise<IConformanceResult[]> {
  const names = options.rules ?? CONFORMANCE_RULES;
  const unknown = names.find((name) => !Object.hasOwn(RULES, name));
  if (unknown !== undefined) {
    throw new RangeError(`"${unknown}" is not a rule. The rules: ${CONFORMANCE_RULES.join(', ')}.`);
  }
  const timeoutMs = options.timeoutMs ?? 10_000;

  const check = async (rule: string, transport: TRunnerTransport): Promise<IConformanceResult> => {
    const probes: Probe[] = [];
    const open = async (origin?: string): Promise<Probe> => {
      const probe = new Probe(timeoutMs);
      await probe.connect(options.url, transport, origin);
      probes.push(probe);
      return probe;
    };
    const context: IRuleContext = {
      open,
      async start() {
        const probe = await open();
        const { result, error } = await probe.request(
          METHOD.INITIALIZE,
          initializeParams(options.token),
        );
        expect(
          error === undefined,
          `initialize gave the error ${error?.code} (${error?.message}).`,
        );
        expect(probe.problems.length === 0, probe.problems.join(' '));
        probe.info = result as IInitializeResult;
        return probe;
      },
      token: options.token,
      programs: { ...CONFORMANCE_PROGRAMS, ...options.programs },
    };
    try {
      await RULES[rule]?.(context);
      const problems = probes.flatMap((probe) => probe.problems);
      expect(problems.length === 0, problems.join(' '));
      return { rule, transport, status: 'pass' };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return { rule, transport, status: error instanceof SkipRule ? 'skip' : 'fail', detail };
    } finally {
      for (const probe of probes) {
        probe.close();
      }
    }
  };

  const queue = (options.transports ?? ['websocket', 'http']).flatMap((transport) =>
    names.map((rule) => ({ rule, transport })),
  );
  const results = new Array<IConformanceResult>(queue.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    for (let index = next++; index < queue.length; index = next++) {
      const item = queue[index];
      if (item !== undefined) {
        results[index] = await check(item.rule, item.transport);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, options.jobs ?? 3) }, worker));
  return results;
}
