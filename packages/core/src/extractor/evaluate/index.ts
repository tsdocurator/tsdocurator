/**
 * @fileoverview
 * @summary Computes the static value of an expression, for decorator arguments.
 * @description
 * A decorator such as `@Component({ selector: 'app-root', standalone: true })` has an
 * argument whose value is known without running the code. The model keeps that value,
 * so a framework plugin can read the selector (P-015 in `docs/PROPOSALS.md`). This file
 * computes it for these expressions:
 *
 * | Expression                                   | Value                         |
 * | -------------------------------------------- | ----------------------------- |
 * | String, number, `true`, `false`, `null`      | The literal                   |
 * | A template literal with no substitutions     | The string                    |
 * | `-` before a number                          | The negative number           |
 * | An array or object literal of these          | The array or the object       |
 * | A key with no value, such as `{ retry }`     | The value of the `const`      |
 * | A `const` with an initializer of these       | The value of the initializer  |
 * | An enum member, such as `Mode.Fast`          | Its constant value            |
 *
 * Every other expression has no value.
 *
 * @example
 * Compute the value of a decorator argument
 * ```ts
 * evaluate(ts, checker, callExpression.arguments[0]); // { selector: 'app-root', standalone: true }
 * ```
 * @author MathAid
 */

export { evaluate } from './evaluate.ts';
