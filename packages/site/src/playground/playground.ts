/**
 * @fileoverview
 * @summary The build side of the playground: which examples can run, on which runtimes, and with which packages (milestone M9.2).
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { environmentHash, manifestText } from '@tsdocurator/runner-protocol';
import { globToRegExp } from '@tsdocurator/workspace';

import { DEFAULT_RUNTIMES, WEB_RUNTIME } from './playground.const.ts';
import type { IPlaygroundOptions, IPlaygroundPlan } from './playground.types.ts';

/**
 * @summary Makes the plan of the playground.
 *
 * @example
 * Example 1: No environment
 * ```ts
 * planPlayground({ server: 'ws://127.0.0.1:4280' }, '1.0.0').environmentOf('src/EXAMPLES.md'); // undefined
 * ```
 *
 * @example
 * Example 2: Only server runtimes
 * ```ts
 * planPlayground({ server, runtimes: ['node'] }, '1.0.0').runtimesOf('browser'); // []
 * ```
 *
 * @param {IPlaygroundOptions} options The options.
 * @param {string} version The version folder of the site.
 * @returns {IPlaygroundPlan} The plan.
 *
 * @internal
 */
export function planPlayground(options: IPlaygroundOptions, version: string): IPlaygroundPlan {
  const runtimes = options.runtimes ?? DEFAULT_RUNTIMES;
  const environments = (options.environments ?? []).map((environment) => {
    const text = manifestText(environment.manifest);
    const hash = environmentHash(text);
    return {
      globs: (environment.files ?? ['**']).map(globToRegExp),
      planned: {
        hash,
        path: `${version}/data/environments/${hash.replace('sha256-', '').slice(0, 16)}.json`,
        text,
      },
    };
  });
  return {
    server: options.server,
    ...(options.sandbox === undefined ? {} : { sandbox: options.sandbox }),
    environments: environments.map(({ planned }) => planned),
    runtimesOf: (runtime) =>
      runtime === 'none'
        ? []
        : runtime === 'browser'
          ? runtimes.filter((id) => id === WEB_RUNTIME)
          : runtimes,
    environmentOf: (file) =>
      environments.find(({ globs }) => globs.some((glob) => glob.test(file)))?.planned,
  };
}
