/**
 * @fileoverview
 * @summary The commands `build` and `create-app`: they write the docs of the workspace.
 * @description
 * ```text
 *   workspace --> model --> pages --> a static site (--out)
 *                                 --> the data of a framework project (--app)
 *                                 --> the protected pages, for the content server (signIn)
 *                                 --> the sandbox page (playground)
 * ```
 *
 * A build checks its options and its folders before it reads the code, so a mistake in the config
 * costs no time. A site with no symbol never replaces a good one.
 *
 * The module is internal: {@linkcode run} is the public function.
 * @author MathAid
 */

export { buildCommand } from './build-command.ts';
