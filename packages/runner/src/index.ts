/**
 * @fileoverview
 * @summary The reference server of the tsdocurator Runner Protocol.
 * @description
 * ```text
 *   server/         WebSocket and HTTP, with the checks of Host and Origin
 *   session/        the protocol for one client
 *   compile/        the files of a run --> one ES module
 *   process/        one Node.js process for each run, with few rights
 *   node/           the Node.js that takes the rights of a program away
 *   packages/       the packages of the documented workspace, from their source
 *   environments/   installed package.json files of the operator
 * ```
 *
 * @example
 * Start the server for the examples of a repository
 * ```ts
 * import { serveRunner } from '@tsdocurator/runner';
 *
 * const runner = await serveRunner({ workspace: '.' });
 * console.log(runner.url);
 * ```
 * @author MathAid
 */

export { NodeMissingError } from './runner.error.ts';
export {
  DEFAULT_LIMITS,
  serveRunner,
  type IRunnerOptions,
  type IRunningRunner,
} from './server/index.ts';
