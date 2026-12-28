/**
 * @fileoverview
 * @summary The build side of the playground: which examples can run, on which runtimes, and with which packages (milestone M9.2).
 * @description
 * tsdocurator does not compile or run an example (P-032). With a runner server in the config, the
 * build marks the examples that the server can run, and the script of the page adds Run and
 * Edit to them. With no server, there is no mark and the site has no code of the playground.
 *
 * ```text
 *   runtime of the example      runtimes of the config ["node", "web"]
 *   any                    -->  node web
 *   browser                -->  web
 *   none                   -->  no mark
 * ```
 *
 * An environment is a `package.json` for some of the example files. The build puts its text in
 * the site and its hash in the page, and the server computes the hash again.
 *
 * @example
 * The plan of a site with one environment
 * ```ts
 * const plan = planPlayground({ server: 'wss://run.example.com', environments: [{ manifest }] }, '1.0.0');
 * plan.runtimesOf('any'); // ['node', 'web']
 * ```
 * @author MathAid
 */

export { planPlayground } from './playground.ts';
export { PLAYGROUND_SCRIPTS } from './playground.const.ts';
export type {
  IPlannedEnvironment,
  IPlaygroundEnvironment,
  IPlaygroundOptions,
  IPlaygroundPlan,
} from './playground.types.ts';
