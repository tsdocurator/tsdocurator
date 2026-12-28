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

import type * as TS from 'typescript';

import type { TJsonValue } from '../model/types.ts';

/**
 * @summary How deep the evaluator follows `const` references before it stops.
 * @description The limit stops a cycle such as `const a = b; const b = a;`.
 * @type {number}
 */
const MAX_DEPTH = 8;

/**
 * @summary Computes the static value of an expression, or returns `undefined`.
 *
 * @description
 * The function reads the expression with the type checker and does not run any code. It
 * returns a {@linkcode TJsonValue} for the expressions in the table of this file and
 * `undefined` for every other expression. An array or object with one part that has no
 * value has no value.
 *
 * The extractor calls this function for each argument of each decorator call.
 *
 * @example
 * Example 1: An object literal
 * ```ts
 * // @Controller({ path: 'cats', version: 2 })
 * evaluate(ts, checker, argument); // { path: 'cats', version: 2 }
 * ```
 *
 * @example
 * Example 2: A reference to a constant
 * ```ts
 * // const PREFIX = 'app'; @Component({ selector: PREFIX })
 * evaluate(ts, checker, argument); // { selector: 'app' }
 * ```
 *
 * @param {typeof TS} ts The TypeScript module of the project.
 * @param {TS.TypeChecker} checker The type checker of the program.
 * @param {TS.Expression} expression The expression.
 * @param {number} [depth=0] How many `const` references the evaluator has followed.
 * @returns {TJsonValue | undefined} The value, or `undefined`.
 *
 * @public
 */
export function evaluate(
  ts: typeof TS,
  checker: TS.TypeChecker,
  expression: TS.Expression,
  depth = 0,
): TJsonValue | undefined {
  if (depth > MAX_DEPTH) {
    return undefined;
  }
  if (
    ts.isParenthesizedExpression(expression) ||
    ts.isAsExpression(expression) ||
    ts.isSatisfiesExpression(expression)
  ) {
    return evaluate(ts, checker, expression.expression, depth);
  }
  if (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)) {
    return expression.text;
  }
  if (ts.isNumericLiteral(expression)) {
    return Number(expression.text);
  }
  if (expression.kind === ts.SyntaxKind.TrueKeyword) {
    return true;
  }
  if (expression.kind === ts.SyntaxKind.FalseKeyword) {
    return false;
  }
  if (expression.kind === ts.SyntaxKind.NullKeyword) {
    return null;
  }
  if (
    ts.isPrefixUnaryExpression(expression) &&
    expression.operator === ts.SyntaxKind.MinusToken &&
    ts.isNumericLiteral(expression.operand)
  ) {
    return -Number(expression.operand.text);
  }
  if (ts.isArrayLiteralExpression(expression)) {
    const values: TJsonValue[] = [];
    for (const element of expression.elements) {
      const value = evaluate(ts, checker, element, depth);
      if (value === undefined) {
        return undefined;
      }
      values.push(value);
    }
    return values;
  }
  if (ts.isObjectLiteralExpression(expression)) {
    return evaluateObject(ts, checker, expression, depth);
  }
  if (ts.isPropertyAccessExpression(expression) || ts.isElementAccessExpression(expression)) {
    const constant = checker.getConstantValue(expression);
    return constant;
  }
  if (ts.isIdentifier(expression)) {
    return evaluateIdentifier(ts, checker, expression, depth);
  }
  return undefined;
}

/**
 * @summary Computes the value of an object literal.
 * @param {typeof TS} ts The TypeScript module of the project.
 * @param {TS.TypeChecker} checker The type checker.
 * @param {TS.ObjectLiteralExpression} expression The object literal.
 * @param {number} depth How many `const` references the evaluator has followed.
 * @returns {TJsonValue | undefined} The object, or `undefined` when a part has no value.
 */
function evaluateObject(
  ts: typeof TS,
  checker: TS.TypeChecker,
  expression: TS.ObjectLiteralExpression,
  depth: number,
): TJsonValue | undefined {
  const result: Record<string, TJsonValue> = {};
  for (const property of expression.properties) {
    let key: string | undefined;
    let value: TJsonValue | undefined;
    if (ts.isPropertyAssignment(property)) {
      const name = property.name;
      key =
        ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)
          ? name.text
          : undefined;
      value = evaluate(ts, checker, property.initializer, depth);
    } else if (ts.isShorthandPropertyAssignment(property)) {
      key = property.name.text;
      value = evaluateIdentifier(ts, checker, property.name, depth);
    }
    if (key === undefined || value === undefined) {
      return undefined;
    }
    result[key] = value;
  }
  return result;
}

/**
 * @summary Computes the value of a name that refers to a `const` with an initializer.
 * @param {typeof TS} ts The TypeScript module of the project.
 * @param {TS.TypeChecker} checker The type checker.
 * @param {TS.Identifier} identifier The name.
 * @param {number} depth How many `const` references the evaluator has followed.
 * @returns {TJsonValue | undefined} The value, or `undefined`.
 */
function evaluateIdentifier(
  ts: typeof TS,
  checker: TS.TypeChecker,
  identifier: TS.Identifier,
  depth: number,
): TJsonValue | undefined {
  if (identifier.text === 'undefined') {
    return undefined;
  }
  let symbol = checker.getSymbolAtLocation(identifier);
  if (symbol !== undefined && (symbol.flags & ts.SymbolFlags.Alias) !== 0) {
    symbol = checker.getAliasedSymbol(symbol);
  }
  const declaration = symbol?.valueDeclaration;
  if (
    declaration === undefined ||
    !ts.isVariableDeclaration(declaration) ||
    declaration.initializer === undefined ||
    (ts.getCombinedNodeFlags(declaration) & ts.NodeFlags.Const) === 0
  ) {
    return undefined;
  }
  return evaluate(ts, checker, declaration.initializer, depth + 1);
}
