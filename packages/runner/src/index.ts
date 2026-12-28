/**
 * @fileoverview
 * @summary The reference server of the tsdocurator Runner Protocol.
 * @description
 * ```text
 *   server.ts        WebSocket and HTTP, with the checks of Host and Origin
 *   session.ts       the protocol for one client
 *   compile.ts       the files of a run --> one ES module
 *   process.ts       one Node.js process for each run, with few rights
 *   packages.ts      the packages of the documented workspace, from their source
 *   environments.ts  installed package.json files of the operator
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

export {
  DEFAULT_LIMITS,
  serveRunner,
  type IRunnerOptions,
  type IRunningRunner,
} from './server/index.ts';
