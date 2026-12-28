/**
 * @fileoverview
 * @summary Computes the static value of an expression, for decorator arguments.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type TS from 'typescript';

import type { TJsonValue } from '../../model/model.types.ts';
import { MAX_DEPTH } from './evaluate.const.ts';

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
    return enumValue(ts, checker, expression);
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
      // The name is a key and a variable at the same time. The type checker gives the key first.
      value = constantValue(
        ts,
        checker,
        checker.getShorthandAssignmentValueSymbol(property),
        depth,
      );
    }
    if (key === undefined || value === undefined) {
      return undefined;
    }
    result[key] = value;
  }
  return result;
}

/**
 * @summary Returns the value of a member of an enum, such as `Mode.Fast` or `Mode['Fast']`.
 * @param {typeof TS} ts The TypeScript module of the project.
 * @param {TS.TypeChecker} checker The type checker.
 * @param {TS.PropertyAccessExpression | TS.ElementAccessExpression} expression The expression.
 * @returns {TJsonValue | undefined} The value, or `undefined` when the expression is not a member of an enum, or when only a run of the code gives the value.
 */
function enumValue(
  ts: typeof TS,
  checker: TS.TypeChecker,
  expression: TS.PropertyAccessExpression | TS.ElementAccessExpression,
): TJsonValue | undefined {
  // For the expression itself, the checker gives a value only when the enum is a `const enum`.
  const name = ts.isPropertyAccessExpression(expression)
    ? expression.name
    : expression.argumentExpression;
  const member = checker.getSymbolAtLocation(name)?.valueDeclaration;
  return member !== undefined && ts.isEnumMember(member)
    ? checker.getConstantValue(member)
    : undefined;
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
  return identifier.text === 'undefined'
    ? undefined
    : constantValue(ts, checker, checker.getSymbolAtLocation(identifier), depth);
}

/**
 * @summary Computes the value of a `const` with an initializer, also when a file imports it.
 * @param {typeof TS} ts The TypeScript module of the project.
 * @param {TS.TypeChecker} checker The type checker.
 * @param {TS.Symbol | undefined} symbol The symbol of the name, or `undefined` when the checker has none.
 * @param {number} depth How many `const` references the evaluator has followed.
 * @returns {TJsonValue | undefined} The value, or `undefined`.
 */
function constantValue(
  ts: typeof TS,
  checker: TS.TypeChecker,
  symbol: TS.Symbol | undefined,
  depth: number,
): TJsonValue | undefined {
  const target =
    symbol !== undefined && (symbol.flags & ts.SymbolFlags.Alias) !== 0
      ? checker.getAliasedSymbol(symbol)
      : symbol;
  const declaration = target?.valueDeclaration;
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
