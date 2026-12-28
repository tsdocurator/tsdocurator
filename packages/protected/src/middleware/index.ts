/**
 * @fileoverview
 * @summary The middleware that gives the protected files of a docs site only to a reader with a valid token.
 * @description
 * The middleware checks each request in this order. No answer tells a reader without a token
 * whether a file exists.
 *
 * ```text
 *   request
 *     |-- OPTIONS ----------------------> 204, with the CORS headers for a known origin
 *     |-- not GET or HEAD --------------> 405
 *     |-- no token, or verify refuses --> 401
 *     |-- allow refuses ----------------> 403
 *     |-- not a file of the folder -----> 404
 *     |-- the reader has this version --> 304
 *     +-- else -------------------------> 200, and no shared cache keeps the file
 * ```
 * @author MathAid
 */

export { protectedContent } from './middleware.ts';
export type { IProtectedContentOptions, TProtectedContentHandler } from './middleware.types.ts';
