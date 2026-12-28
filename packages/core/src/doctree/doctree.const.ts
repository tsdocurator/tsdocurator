/**
 * @fileoverview
 * @summary The constants of the comment tree.
 * @description
 * Each list is frozen. Its type in the types file comes from it, so there is one list for each kind of value.
 * @author MathAid
 */

/**
 * @summary The ways to read the content of a tag, by name.
 * @description
 * The type {@linkcode TTagSyntax} is a value of this list, and its page shows an example of each syntax.
 *
 * @example
 * Define a tag with a text
 * ```ts
 * const route = { name: 'route', syntax: TAG_SYNTAX.TEXT, placements: [TAG_PLACEMENT.BLOCK], standards: [TAG_STANDARD.CUSTOM] };
 * ```
 * @public
 */
export const TAG_SYNTAX = Object.freeze({
  /** No content. */
  MODIFIER: 'modifier',
  /** Free text with inline tags. */
  TEXT: 'text',
  /** An optional type, a name and a text. */
  PARAMETER: 'parameter',
  /** An optional type and a text. */
  TYPED_TEXT: 'typed-text',
  /** An optional constraint, a name and a text. */
  TYPE_PARAMETER: 'type-parameter',
  /** An optional type, a name and a text. The name is the name of the type. */
  TYPEDEF: 'typedef',
  /** A reference, then a text. */
  REFERENCE: 'reference',
  /** A title, then code. */
  EXAMPLE: 'example',
  /** An optional value in braces and a text. */
  VALUE: 'value',
  /** Text as written, with no inline tags. */
  CODE: 'code',
} as const);

/**
 * @summary The places where a tag can stand, by name.
 * @description
 * The type {@linkcode TTagPlacement} is a value of this list.
 *
 * @example
 * Find the inline tags of the registry
 * ```ts
 * STANDARD_TAGS.filter((tag) => tag.placements.includes(TAG_PLACEMENT.INLINE));
 * ```
 * @public
 */
export const TAG_PLACEMENT = Object.freeze({
  /** At the start of a line, `@name`. */
  BLOCK: 'block',
  /** Inside text, `{@name}`. */
  INLINE: 'inline',
} as const);

/**
 * @summary The standards that define a tag, by name.
 * @description
 * The type {@linkcode TTagStandard} is a value of this list.
 *
 * @example
 * Find the tags of Javadoc
 * ```ts
 * STANDARD_TAGS.filter((tag) => tag.standards.includes(TAG_STANDARD.JAVADOC));
 * ```
 * @public
 */
export const TAG_STANDARD = Object.freeze({
  /** Javadoc. */
  JAVADOC: 'javadoc',
  /** JSDoc. */
  JSDOC: 'jsdoc',
  /** TSDoc. */
  TSDOC: 'tsdoc',
  /** A tag of this tool. */
  TSDOCURATOR: 'tsdocurator',
  /** A tag of a `tsdoc.json` file or of a tag plugin. */
  CUSTOM: 'custom',
} as const);

/**
 * @summary The forms of a reference, by name.
 * @description
 * The type {@linkcode TReferenceSyntax} is a value of this list.
 *
 * @example
 * Find a web address
 * ```ts
 * parseReference('https://example.com').reference?.syntax === REFERENCE_SYNTAX.URL; // true
 * ```
 * @public
 */
export const REFERENCE_SYNTAX = Object.freeze({
  /** The form of this tool, `@scope/pkg/path:Class#member(Type)`. */
  JAVADOC: 'javadoc',
  /** A TSDoc declaration reference. */
  TSDOC: 'tsdoc',
  /** A JSDoc name path. */
  JSDOC: 'jsdoc',
  /** A web address. */
  URL: 'url',
} as const);

/**
 * @summary The kinds of the nodes of a comment, by name.
 * @description
 * Each node of the tree has one of these values in `kind`. TypeScript narrows the type of the node after
 * a comparison with a name of the list.
 *
 * @example
 * Get the text of the first node
 * ```ts
 * const first = doc.body[0];
 * const text = first?.kind === NODE_KIND.TEXT ? first.text : '';
 * ```
 * @public
 */
export const NODE_KIND = Object.freeze({
  /** A run of plain text, {@linkcode ITextNode}. */
  TEXT: 'text',
  /** A code span, {@linkcode ICodeSpanNode}. */
  CODE_SPAN: 'codeSpan',
  /** A code fence, {@linkcode ICodeFenceNode}. */
  CODE_FENCE: 'codeFence',
  /** An inline tag, {@linkcode IInlineTagNode}. */
  INLINE_TAG: 'inlineTag',
  /** A block tag, {@linkcode IBlockTagNode}. */
  BLOCK_TAG: 'blockTag',
  /** The whole comment, {@linkcode IDocComment}. */
  DOC_COMMENT: 'docComment',
} as const);

/**
 * @summary The main names of the tags that the tool itself reads, by name.
 * @description
 * A node of a tag has its main name in `canonicalName`, so `@return` has the name `returns`. This list has
 * only the tags that change what the tool does or where a page shows the text. The full list is
 * {@linkcode STANDARD_TAGS}.
 *
 * @example
 * Read the text of `@since`
 * ```ts
 * doc.blocks.find((block) => block.canonicalName === TAG.SINCE)?.content;
 * ```
 * @public
 */
export const TAG = Object.freeze({
  /** An early version. */
  ALPHA: 'alpha',
  /** The person who wrote the code. */
  AUTHOR: 'author',
  /** A version before the release. */
  BETA: 'beta',
  /** The entry point that has the page of the symbol. */
  CANONICAL: 'canonical',
  /** The description of a class. */
  CLASSDESC: 'classdesc',
  /** Text in the font of code. */
  CODE: 'code',
  /** The value of a constant. */
  CONSTANT: 'constant',
  /** The owner of the rights. */
  COPYRIGHT: 'copyright',
  /** Marks a function as a decorator. */
  DECORATOR: 'decorator',
  /** The default value. */
  DEFAULT_VALUE: 'defaultValue',
  /** What to use now. */
  DEPRECATED: 'deprecated',
  /** The long text. */
  DESCRIPTION: 'description',
  /** The type of the values of an object. */
  ENUM: 'enum',
  /** A title and code. */
  EXAMPLE: 'example',
  /** A symbol that can change in any version. */
  EXPERIMENTAL: 'experimental',
  /** Takes the comment of another symbol. */
  INHERIT_DOC: 'inheritDoc',
  /** Not a part of the public API. */
  INTERNAL: 'internal',
  /** The license of the code. */
  LICENSE: 'license',
  /** A link. */
  LINK: 'link',
  /** A link in the font of code. */
  LINKCODE: 'linkcode',
  /** A link in the font of the text. */
  LINKPLAIN: 'linkplain',
  /** The type of a member. */
  MEMBER: 'member',
  /** The name of a module. */
  MODULE: 'module',
  /** A note. */
  NOTE: 'note',
  /** A parameter. */
  PARAM: 'param',
  /** A field of a `@typedef`. */
  PROPERTY: 'property',
  /** The long text in TSDoc. */
  REMARKS: 'remarks',
  /** The result of a function. */
  RETURNS: 'returns',
  /** A reference to more information. */
  SEE: 'see',
  /** The version that added the symbol. */
  SINCE: 'since',
  /** One sentence. */
  SUMMARY: 'summary',
  /** A type parameter. */
  TEMPLATE: 'template',
  /** An error, and its reason. */
  THROWS: 'throws',
  /** The type of a value. */
  TYPE: 'type',
  /** The value of a constant, inside text. */
  VALUE: 'value',
  /** The version of the symbol. */
  VERSION: 'version',
} as const);
