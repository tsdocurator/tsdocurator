/**
 * @fileoverview
 * @summary The helpers of the build of a past release.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { NETWORK_VARIABLES, PLAIN_VARIABLES } from './release-build.const.ts';
import type { ICleanOptions } from './release-build.types.ts';

/**
 * @summary Makes the environment of a program that works on an old release: only the variables that it needs.
 *
 * @example
 * Example 1: A token does not pass
 * ```ts
 * cleanEnvironment({ PATH: '/bin', NPM_TOKEN: 'x' }); // { PATH: '/bin' }
 * ```
 *
 * @example
 * Example 2: The install can use a proxy, and a variable of the config
 * ```ts
 * cleanEnvironment(process.env, { network: true, names: ['NPM_TOKEN'] });
 * ```
 *
 * @param {NodeJS.ProcessEnv} env The environment of tsdocurator.
 * @param {ICleanOptions} [options] What passes too.
 * @returns {NodeJS.ProcessEnv} The new environment.
 *
 * @internal
 */
export function cleanEnvironment(
  env: NodeJS.ProcessEnv,
  options: ICleanOptions = {},
): NodeJS.ProcessEnv {
  const names = new Set(options.names ?? []);
  return Object.fromEntries(
    Object.entries(env).filter(
      ([name]) =>
        PLAIN_VARIABLES.test(name) ||
        names.has(name) ||
        (options.network === true && NETWORK_VARIABLES.test(name)),
    ),
  );
}

/**
 * @summary Returns the last lines of an output, which have the reason of a failure.
 * @param {string} text The output.
 * @returns {string} The lines, each one with two spaces before it.
 */
export function lastLines(text: string): string {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .slice(-8)
    .map((line) => `  ${line}`)
    .join('\n');
}
