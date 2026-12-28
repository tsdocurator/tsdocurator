/**
 * @fileoverview
 * @summary The environments of the reference server: a `package.json` with its installed packages.
 * @description
 * The operator gives the manifests. A client sends a manifest too, but only one with the same
 * hash works: a manifest from a client would let any page install packages on the server.
 *
 * ```text
 *   --environment docs/examples.package.json
 *        |  LF line ends, SHA-256
 *        v
 *   <cache>/<hash>/package.json      without the packages of the workspace
 *   <cache>/<hash>/node_modules/     npm install --ignore-scripts, one time
 * ```
 * @author MathAid
 */

export { createEnvironments } from './environments.ts';
export type { IEnvironments, IPreparedEnvironment } from './environments.types.ts';
