/**
 * @fileoverview
 * @summary Splits a model into its public part and its protected part, for a site with sign-in (M10.3).
 * @description
 * The globs of `signIn.protect` name source files of the workspace. A build with sign-in makes
 * the site two times: one time from the whole model, and one time from the model that
 * {@linkcode publicModel} returns. The second one does not have the protected parts, so no page
 * and no data file of the public site can hold them (R-27).
 *
 * ```text
 *   whole model ----------------> every page  --> the protected folder (the content server)
 *        |
 *        +--> publicModel(...) -> public pages --> the output folder (the web server)
 *                                 + one empty page for each protected page
 * ```
 *
 * | A glob matches                    | Protected                                              |
 * | --------------------------------- | ------------------------------------------------------ |
 * | the `package.json` of a package   | the package, with its modules, symbols and examples    |
 * | a source file                     | its module, and the symbols that it declares           |
 * | a Markdown file                   | the resource, or the examples of the file              |
 * | a file that a document links to   | the copy of the file                                   |
 * | everything, with `**`             | the whole site                                         |
 *
 * @example
 * The model of the public pages
 * ```ts
 * publicModel(model, protection(['packages/secret/**']).covers);
 * ```
 * @author MathAid
 */

export { protection, publicModel, withoutIds } from './protected.ts';
export type { IHidden, IProtection } from './protected.types.ts';
