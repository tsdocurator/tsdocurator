/**
 * @fileoverview
 * @summary Checks that a content server keeps the rules of `openapi.json`, whatever its language.
 * @description
 * A site can use any content server: this package, a worker at the edge, or a server of the
 * owner. {@linkcode checkContentServer} sends real requests to it, and tells which rules it
 * keeps.
 *
 * ```text
 *   checkContentServer --(no token, a wrong token, the token)--> the server
 *                      <-- one IContentCheck for each rule
 * ```
 * @author MathAid
 */

export { checkContentServer } from './conformance.ts';
export type { IContentCheck, IContentCheckOptions } from './conformance.types.ts';
