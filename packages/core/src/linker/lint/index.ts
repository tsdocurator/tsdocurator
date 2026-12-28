/**
 * @fileoverview
 * @summary The lint rules of `tsdocurator lint`: the tsdocurator equivalent of the Javadoc `-Xdoclint`.
 * @description
 * {@linkcode lintModel} reads a linked {@linkcode IDocModel} and reports these problems:
 *
 * | Code               | Severity | Problem                                                                 |
 * | ------------------ | -------- | ----------------------------------------------------------------------- |
 * | `missing-doc`      | warning  | A public symbol or a public member has no doc comment and inherits none  |
 * | `unknown-param`    | warning  | A `@param` names no parameter of the signatures                          |
 * | `missing-param`    | warning  | A comment documents some parameters but not all                          |
 * | `reference-syntax` | info     | A reference uses the TSDoc or JSDoc form: the Javadoc form is suggested  |
 *
 * A public symbol is one whose page is an entry point (`entry` or `namespace`). A public
 * member is a member of a public symbol that is not `private` or `protected`.
 *
 * The link problems (`unresolved-link`, `ambiguous-link`) and the comment parser problems
 * come from the linker and the parser, so the CLI shows them with these.
 *
 * @example
 * Lint a model
 * ```ts
 * for (const problem of lintModel(model)) console.log(problem.file, problem.line, problem.message);
 * ```
 * @author MathAid
 */

export { lintModel } from './lint.ts';
