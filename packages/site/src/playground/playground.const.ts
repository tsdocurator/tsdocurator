/**
 * @fileoverview
 * @summary The constants of the live examples.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The id of the runtime that runs in the page of the reader.
 * @type {string}
 */
export const WEB_RUNTIME = 'web';

/**
 * @summary The runtimes of a config that names none: those of the reference server.
 * @type {readonly string[]}
 */
export const DEFAULT_RUNTIMES: readonly string[] = Object.freeze(['node', WEB_RUNTIME]);

/**
 * @summary The scripts of the playground in the assets of this package, which a site with no server does not have. `sandboxScripts` of the protocol gives the two of the frame.
 * @type {readonly string[]}
 * @internal
 */
export const PLAYGROUND_SCRIPTS: readonly string[] = Object.freeze([
  'js/playground.js',
  'js/runner-client.js',
]);
