/**
 * @fileoverview
 * @summary The `field-docs` lint rule: every field has its own doc comment.
 * @description
 * This file holds the rule that enforces the field rule of section 3 of
 * `docs/CONVENTIONS.md`. The rule reports each of these declarations when no `/** *\/`
 * comment comes directly before it:
 *
 * | Declaration                                   | Example                          |
 * | --------------------------------------------- | -------------------------------- |
 * | A member of an interface or a type literal    | `readonly name: string;`         |
 * | An index signature                            | `[key: string]: unknown;`        |
 * | A class field, also `#private` and `private`  | `readonly #byKey = new Map();`   |
 * | An enum member                                | `North = 'N',`                   |
 * | A variable at the top level of a module       | `const LIMIT = 10;`              |
 *
 * A doc comment on the parent type does not count for its members. A line comment
 * (`//`) or a plain block comment does not count.
 *
 * @example
 * Enable the rule in a flat config
 * ```js
 * export default [{ plugins: { internal }, rules: { 'internal/field-docs': 'error' } }];
 * ```
 *
 * @see [The writing conventions](/docs/CONVENTIONS.md)
 * @author MathAid
 */

import { ESLintUtils, type TSESTree } from '@typescript-eslint/utils';

/**
 * @summary Makes the URL of the documentation of a rule.
 * @description Every rule of this plugin links to the conventions document.
 * @param {string} _name The name of the rule.
 * @returns {string} The path of the conventions document.
 */
const createRule = ESLintUtils.RuleCreator((_name) => 'docs/CONVENTIONS.md#3-writing');

/**
 * @summary The `field-docs` rule.
 *
 * @description
 * The rule visits the declarations in the table of this file and looks at the comments
 * directly before each one. For a top-level variable inside an `export` statement, it
 * looks before the `export` keyword. It reports `missingDoc` when none of the comments
 * is a doc comment. The rule needs no type information.
 *
 * @example
 * Example 1: Code that the rule accepts
 * ```ts
 * interface IPoint {
 *   /** The distance from the left. *\/
 *   readonly x: number;
 * }
 * ```
 *
 * @example
 * Example 2: Code that the rule reports
 * ```ts
 * interface IPoint {
 *   readonly x: number; // missingDoc
 * }
 * ```
 *
 * @public
 */
export const fieldDocs = createRule({
  /** The name of the rule in the plugin. */
  name: 'field-docs',
  /** The data that ESLint shows about the rule. */
  meta: {
    /** The rule asks for documentation; it does not find a bug. */
    type: 'suggestion',
    /** The documentation of the rule. */
    docs: {
      /** One line about the rule. */
      description:
        'Require a doc comment on every interface member, class field, enum member and top-level variable.',
    },
    /** The messages that the rule reports, by message id. */
    messages: {
      /** A field has no doc comment of its own. */
      missingDoc:
        'Add a /** */ doc comment to "{{name}}". Every field has its own doc comment (docs/CONVENTIONS.md 3).',
    },
    /** The rule has no options. */
    schema: [],
  },
  /** The rule has no options, so it has no default options. */
  defaultOptions: [],
  /**
   * @summary Makes the visitors of the rule for one file.
   * @param {RuleContext} context The ESLint context of the file.
   * @returns {RuleListener} The visitors for the declarations in the table of this file.
   */
  create(context) {
    /** The source code of the file, for its comments. */
    const sourceCode = context.sourceCode;

    /**
     * @summary Reports a declaration when no doc comment comes directly before it.
     * @param {TSESTree.Node} node The node whose comments to read.
     * @param {TSESTree.Node} target The node to report.
     * @param {string} name The name for the message.
     */
    function check(node: TSESTree.Node, target: TSESTree.Node, name: string): void {
      const documented = sourceCode
        .getCommentsBefore(node)
        .some((comment) => comment.type === 'Block' && comment.value.startsWith('*'));
      if (!documented) {
        context.report({ node: target, messageId: 'missingDoc', data: { name } });
      }
    }

    /**
     * @summary Returns a short name for a declaration, for the message.
     * @param {TSESTree.Node} node The declaration or its key.
     * @returns {string} The name, or the start of the source text.
     */
    function nameOf(node: TSESTree.Node): string {
      if (node.type === 'Identifier' || node.type === 'PrivateIdentifier') {
        return node.type === 'PrivateIdentifier' ? `#${node.name}` : node.name;
      }
      if (node.type === 'Literal') {
        return String(node.value);
      }
      return sourceCode.getText(node).split('\n')[0]?.slice(0, 40) ?? '';
    }

    return {
      TSPropertySignature(node) {
        check(node, node, nameOf(node.key));
      },
      TSIndexSignature(node) {
        check(node, node, nameOf(node));
      },
      PropertyDefinition(node) {
        check(node, node, nameOf(node.key));
      },
      TSEnumMember(node) {
        check(node, node, nameOf(node.id));
      },
      VariableDeclaration(node) {
        const parent = node.parent;
        const statement = parent.type === 'ExportNamedDeclaration' ? parent : node;
        if (statement.parent?.type !== 'Program') {
          return;
        }
        const names = node.declarations.map((declaration) => nameOf(declaration.id)).join(', ');
        check(statement, node, names);
      },
    };
  },
});
