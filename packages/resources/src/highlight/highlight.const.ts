/**
 * @fileoverview
 * @summary The constants of the syntax colors.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The scopes of the grammars for each role. A scope that is more exact wins, as in VS Code.
 * @description The groups follow the themes Light+ and Dark+ of VS Code. The key is also the class, after `tdc-`.
 * @type {Readonly<Record<string, readonly string[]>>}
 */
export const ROLES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  keyword: Object.freeze([
    'keyword',
    'storage',
    'constant.language',
    'variable.language',
    'entity.name.tag',
    'punctuation.definition.tag',
    'markup.heading',
    'keyword.operator.new',
    'keyword.operator.expression',
    'keyword.operator.logical.python',
  ]),
  control: Object.freeze(['keyword.control', 'keyword.other.using', 'keyword.operator.delete']),
  type: Object.freeze([
    'entity.name.type',
    'entity.name.class',
    'entity.name.namespace',
    'entity.other.inherited-class',
    'support.type',
    'support.class',
    'storage.type.annotation',
  ]),
  name: Object.freeze(['entity.name.function', 'support.function', 'entity.name.command']),
  param: Object.freeze([
    'variable',
    'support.variable',
    'support.type.property-name',
    'entity.other.attribute-name',
    'entity.name.tag.yaml',
    'meta.object-literal.key',
  ]),
  string: Object.freeze(['string', 'markup.deleted', 'markup.inline.raw']),
  number: Object.freeze(['constant.numeric', 'keyword.other.unit', 'markup.inserted']),
  comment: Object.freeze(['comment', 'punctuation.definition.comment']),
  // These scopes are a part of a scope above, and have the color of plain text.
  '': Object.freeze([
    'keyword.operator',
    'punctuation.definition.variable',
    'punctuation.separator.key-value',
    'meta.template.expression',
    'string.unquoted.plain.out.yaml',
  ]),
});

/**
 * @summary The names of the roles. The place of a role is its color in the theme.
 * @type {readonly string[]}
 */
export const NAMES: readonly string[] = Object.freeze([
  '',
  ...Object.keys(ROLES).filter((name) => name !== ''),
]);

/**
 * @summary A line with more characters than this stays plain. It is data, such as a minified file.
 * @type {number}
 */
export const MAX_LINE = 2000;

/**
 * @summary The most results that stay in the memory. A site writes the same code for each language, and for the search.
 * @type {number}
 */
export const MAX_KEPT = 5000;
