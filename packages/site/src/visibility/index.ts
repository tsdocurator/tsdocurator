/**
 * @fileoverview
 * @summary Leaves out what a user of a library cannot import, or must not use (`visibility: 'public'`).
 * @description
 * The model has every symbol that a module exports, also the ones that only other files of the
 * package import. The people who work on the package want them, and its users do not:
 *
 * | Part                                                     | `all` | `public` |
 * | -------------------------------------------------------- | ----- | -------- |
 * | what an entry point exports                              | yes   | yes      |
 * | the barrels that an entry point reaches                  | yes   | yes      |
 * | a symbol or a member with the tag `@internal`            | yes   | no       |
 * | a symbol that no entry point exports, and its module     | yes   | no       |
 *
 * A project with no entry points, such as an application, keeps all its modules, and loses only
 * what has the tag `@internal`.
 *
 * @example
 * The docs for the users of a library
 * ```ts
 * generateSite(visibleModel(model, 'public'), { version: '1.0.0' });
 * ```
 * @author MathAid
 */

export { visibleModel } from './visibility.ts';
export type { TVisibility } from './visibility.types.ts';
