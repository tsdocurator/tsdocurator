/**
 * @fileoverview
 * @summary Writes the signatures of a symbol as HTML, with links on the type names.
 * @description
 * A signature is built from the parts of the model, not copied from the source, so every
 * type name that the model resolved becomes a link:
 *
 * | Kind                                   | Form                                                   |
 * | -------------------------------------- | ------------------------------------------------------ |
 * | function, method, generator, decorator | `[modifiers] name<T>(a: A, b?: B = 1): R` per overload |
 * | constructor                            | `constructor(a: A)`                                    |
 * | class, interface                       | `class Name<T> extends A implements B`                 |
 * | type alias, union, object type         | `type Name<T> = ...`                                    |
 * | enum, namespace                        | `enum Name`, `namespace Name`                          |
 * | enum member                            | `Name = value`                                         |
 * | field, accessor, variable              | `[const] name: Type = value`                           |
 *
 * @example
 * Write the signatures of a method
 * ```ts
 * signaturesHtml(symbol, href); // ['<span class="tdc-name">enqueue</span>(item: T): void']
 * ```
 * @author MathAid
 */

export { signaturesHtml } from './signature.ts';
