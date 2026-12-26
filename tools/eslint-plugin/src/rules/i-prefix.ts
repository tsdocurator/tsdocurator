/**
 * @fileoverview
 * @summary The `i-prefix` lint rule: object-shaped types have the `I` prefix, other types do not.
 * @description
 * This file holds the rule that enforces section 2.1 of `docs/CONVENTIONS.md`. The rule
 * reads the resolved type of each interface and each type alias with the type checker.
 * An object shape must have a name that starts with `I` and an upper-case letter. A
 * function type, an array, a tuple, a primitive or a union of primitives must not.
 *
 * ```text
 *   interface / type alias
 *          |
 *          v
 *   resolved type --> isObjectShape? --yes--> name must match /^I[A-Z]/
 *                            |
 *                            no ---------> name must not match /^I[A-Z]/
 * ```
 *
 * The built-in `@typescript-eslint/naming-convention` rule cannot do this. It reads only
 * the syntax, so it cannot tell an object alias from a function alias or a union alias.
 *
 * @example
 * Enable the rule in a flat config
 * ```js
 * import internal from '@tsdocurator/eslint-plugin-internal';
 *
 * export default [
 *   {
 *     plugins: { internal },
 *     rules: { 'internal/i-prefix': 'error' },
 *   },
 * ];
 * ```
 *
 * @see [The naming convention](/docs/CONVENTIONS.md)
 * @author MathAid
 */

import { ESLintUtils, type TSESTree } from '@typescript-eslint/utils';
import ts from 'typescript';

/**
 * @summary The pattern of a name that has the `I` prefix.
 * @description
 * A name has the prefix when it starts with `I` and the next letter is upper case, for
 * example `IJSDoclet`. A name such as `Item` does not have the prefix.
 * @type {RegExp}
 * @constant {/^I[A-Z]/}
 */
const PREFIX = /^I[A-Z]/;

/**
 * @summary The type flags of values that make an intersection a branded primitive.
 * @description
 * An intersection that has one of these types, for example `string & { __brand: 'Id' }`,
 * is a branded primitive. It is not an object shape.
 * @type {number}
 */
const PRIMITIVE_FLAGS =
  ts.TypeFlags.StringLike |
  ts.TypeFlags.NumberLike |
  ts.TypeFlags.BigIntLike |
  ts.TypeFlags.BooleanLike |
  ts.TypeFlags.ESSymbolLike |
  ts.TypeFlags.EnumLike;

/**
 * @summary The type flags that a union ignores when it decides if it is an object shape.
 * @description
 * `IFoo | undefined` is still an object shape, so the rule skips `undefined` and `null`.
 * @type {number}
 */
const NULLISH_FLAGS = ts.TypeFlags.Undefined | ts.TypeFlags.Null;

/**
 * @summary Tells if a type is an object shape, as section 2.1 of the conventions defines it.
 *
 * @description
 * The function takes a resolved {@linkcode ts.Type} and the {@linkcode ts.TypeChecker} that
 * made it. It returns `true` for a type that has named properties, and for a union whose
 * members are all object shapes. It returns `false` for function types (call or construct
 * signatures with no properties), arrays, tuples, primitives, unions of primitives and
 * branded primitives.
 *
 * The `i-prefix` rule uses this function to decide which names need the prefix. The
 * function is also exported for the tests of the rule.
 *
 * @example
 * Example 1: An object literal type
 * ```ts
 * // type IPoint = { x: number; y: number }
 * isObjectShape(checker.getTypeAtLocation(aliasName), checker); // true
 * ```
 *
 * @example
 * Example 2: A function type
 * ```ts
 * // type Emit = (path: string) => void
 * isObjectShape(checker.getTypeAtLocation(aliasName), checker); // false
 * ```
 *
 * @param {ts.Type} type The resolved type to examine.
 * @param {ts.TypeChecker} checker The type checker that resolved `type`.
 * @returns {boolean} `true` when `type` is an object shape, else `false`.
 *
 * @public
 */
export function isObjectShape(type: ts.Type, checker: ts.TypeChecker): boolean {
  if (type.isUnion()) {
    const members = type.types.filter((member) => (member.flags & NULLISH_FLAGS) === 0);
    // The list is empty only when every member is `undefined` or `null`.
    // Such a union is not an object shape.
    return members.length > 0 && members.every((member) => isObjectShape(member, checker));
  }
  if (type.isIntersection()) {
    if (type.types.some((member) => (member.flags & PRIMITIVE_FLAGS) !== 0)) {
      return false;
    }
    return type.types.some((member) => isObjectShape(member, checker));
  }
  if ((type.flags & ts.TypeFlags.TypeParameter) !== 0) {
    const constraint = checker.getBaseConstraintOfType(type);
    return constraint !== undefined && constraint !== type && isObjectShape(constraint, checker);
  }
  if ((type.flags & ts.TypeFlags.Object) === 0) {
    return false;
  }
  if (checker.isArrayType(type) || checker.isTupleType(type)) {
    return false;
  }
  const signatures = type.getCallSignatures().length + type.getConstructSignatures().length;
  return !(signatures > 0 && type.getProperties().length === 0);
}

/**
 * @summary Makes the URL of the documentation of a rule.
 * @description
 * The rules of this plugin are documented in `docs/CONVENTIONS.md`, so every rule links
 * to that file.
 * @param {string} _name The name of the rule.
 * @returns {string} The path of the conventions document.
 */
const createRule = ESLintUtils.RuleCreator((_name) => 'docs/CONVENTIONS.md#21-the-i-prefix');

/**
 * @summary The `i-prefix` rule.
 *
 * @description
 * The rule examines each `interface` and `type` declaration. It gets the resolved type
 * with the type checker and calls {@linkcode isObjectShape}. It reports `missingPrefix` when
 * an object shape has no `I` prefix, and `unexpectedPrefix` when another type has it.
 *
 * The rule needs type information. Use it with `parserOptions.projectService`.
 *
 * @example
 * Example 1: Code that the rule accepts
 * ```ts
 * interface IPlugin { name: string }
 * type Emit = (path: string) => void;
 * type SymbolKind = 'class' | 'interface';
 * ```
 *
 * @example
 * Example 2: Code that the rule reports
 * ```ts
 * interface Plugin { name: string }   // missingPrefix
 * type IEmit = () => void;            // unexpectedPrefix
 * ```
 *
 * @public
 */
export const iPrefix = createRule({
  /** The name of the rule in the plugin. */
  name: 'i-prefix',
  /** The data that ESLint shows about the rule. */
  meta: {
    /** The rule suggests a better name; it does not find a bug. */
    type: 'suggestion',
    /** The documentation of the rule. */
    docs: {
      /** One line about the rule. */
      description:
        'Require the I prefix on object-shaped interfaces and type aliases, and forbid it on other types.',
    },
    /** The messages that the rule reports, by message id. */
    messages: {
      /** An object shape has no `I` prefix. */
      missingPrefix:
        '"{{name}}" is an object shape. Add the I prefix: "I{{name}}" (docs/CONVENTIONS.md 2.1).',
      /** A type that is not an object shape has the `I` prefix. */
      unexpectedPrefix:
        '"{{name}}" is not an object shape (function, array, tuple or primitive). Remove the I prefix (docs/CONVENTIONS.md 2.1).',
    },
    /** The rule has no options. */
    schema: [],
  },
  /** The rule has no options, so it has no default options. */
  defaultOptions: [],
  /**
   * @summary Makes the visitors of the rule for one file.
   * @param {RuleContext} context The ESLint context of the file.
   * @returns {RuleListener} The visitors for interface and type alias declarations.
   */
  create(context) {
    /** The parser services, which map ESTree nodes to TypeScript nodes. */
    const services = ESLintUtils.getParserServices(context);
    /** The type checker of the program that holds the file. */
    const checker = services.program.getTypeChecker();

    /**
     * @summary Examines one declaration and reports a wrong name.
     * @description
     * Gets the type of the declared name and compares the result of
     * {@linkcode isObjectShape} with the prefix of the name.
     * @param {TSESTree.Identifier} id The name of the declaration.
     */
    function check(id: TSESTree.Identifier): void {
      const tsNode = services.esTreeNodeToTSNodeMap.get(id);
      const type = checker.getTypeAtLocation(tsNode);
      const shape = isObjectShape(type, checker);
      const prefixed = PREFIX.test(id.name);
      if (shape && !prefixed) {
        context.report({ node: id, messageId: 'missingPrefix', data: { name: id.name } });
      } else if (!shape && prefixed) {
        context.report({ node: id, messageId: 'unexpectedPrefix', data: { name: id.name } });
      }
    }

    return {
      TSInterfaceDeclaration(node) {
        check(node.id);
      },
      TSTypeAliasDeclaration(node) {
        check(node.id);
      },
    };
  },
});
