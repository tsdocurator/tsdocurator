/**
 * @fileoverview
 * @summary The types of the comment tree: nodes, tag definitions, references and diagnostics.
 * @description
 * The comment tree is the tsdocurator equivalent of the Javadoc `com.sun.source.doctree` API.
 * The parser turns one `/** ... *\/` comment into an {@linkcode IDocComment}. The comment
 * has a body (the text before the first block tag) and a list of block tags. The body and
 * the content of each block tag are lists of inline nodes.
 *
 * ```text
 *   IDocComment
 *   +-- body: TInlineNode[]          text, code spans, code fences, {@inline tags}
 *   +-- blocks: IBlockTagNode[]
 *       +-- @param {type} name ...   type, parameter, content
 *       +-- @see Reference ...       reference, content
 *       +-- @example Title ...       title, content (code fences)
 * ```
 *
 * Every node has a {@linkcode ISourceRange}: the offsets of the node in the source text, so
 * a message can point at the exact place in the file.
 *
 * @example
 * Walk the block tags of a parsed comment
 * ```ts
 * const { comment } = parseDocComment(text);
 * for (const block of comment.blocks) {
 *   console.log(block.canonicalName, block.range.start);
 * }
 * ```
 *
 * @see [Section 2: Javadoc as the model](/docs/ARCHITECTURE.md)
 * @author MathAid
 */

import type { TAG_SYNTAX, TAG_PLACEMENT, TAG_STANDARD, REFERENCE_SYNTAX } from './doctree.const.ts';

/**
 * @summary A part of the source text, as two offsets.
 * @description
 * `start` is the offset of the first character. `end` is the offset after the last
 * character, so `end - start` is the length. The offsets count UTF-16 code units from the
 * start of the source text that the parser got.
 * @public
 */
export interface ISourceRange {
  /** The offset of the first character. */
  readonly start: number;
  /** The offset after the last character. */
  readonly end: number;
}

/**
 * @summary How the parser reads the content of a tag.
 * @description
 * | Syntax           | Form                                       | Examples                         |
 * | ---------------- | ------------------------------------------ | -------------------------------- |
 * | `modifier`       | No content                                 | `@public`, `@readonly`           |
 * | `text`           | Free text with inline tags                 | `@remarks`, `@deprecated`        |
 * | `parameter`      | `{type}` (optional), name, text            | `@param`, `@property`            |
 * | `typed-text`     | `{type}` (optional), text                  | `@returns`, `@throws`, `@type`   |
 * | `type-parameter` | `{constraint}` (optional), name, text      | `@template`, `@typeParam`        |
 * | `typedef`        | `{type}` (optional), name, text            | `@typedef`, `@callback`          |
 * | `reference`      | A reference, then text                     | `@see`, `{@link}`, `{@value}`    |
 * | `example`        | A title, then code                         | `@example`                       |
 * | `value`          | `{value}` (optional), text                 | `@constant`, `@defaultValue`     |
 * | `code`           | Text as written, with no inline tags       | `{@code}`, `{@literal}`          |
 * @public
 */
export type TTagSyntax = (typeof TAG_SYNTAX)[keyof typeof TAG_SYNTAX];

/**
 * @summary Where a tag can stand.
 * @description `block`: at the start of a line, `@name`. `inline`: inside text, `{@name}`.
 * @public
 */
export type TTagPlacement = (typeof TAG_PLACEMENT)[keyof typeof TAG_PLACEMENT];

/**
 * @summary The standard that defines a tag.
 * @description `custom` is for tags from a `tsdoc.json` file or from a tag plugin.
 * @public
 */
export type TTagStandard = (typeof TAG_STANDARD)[keyof typeof TAG_STANDARD];

/**
 * @summary The definition of one tag: its name, syntax and placements.
 *
 * @description
 * The parser looks up each tag that it finds in a tag registry. The definition tells the
 * parser how to read the content (`syntax`) and where the tag can stand (`placements`).
 * An alias, such as `@return`, names its main tag in `canonical`. Names are matched with
 * no regard to case, as in TSDoc, so `@inheritdoc` and `@inheritDoc` are the same tag.
 *
 * This is the tsdocurator equivalent of a Javadoc taglet. A `tsdoc.json` file or a tag plugin
 * adds definitions to the registry.
 *
 * @example
 * Example 1: A block tag that a project adds
 * ```ts
 * const route: ITagDefinition = {
 *   name: 'route',
 *   syntax: 'text',
 *   placements: ['block'],
 *   standards: ['custom'],
 * };
 * ```
 *
 * @example
 * Example 2: An alias of a standard tag
 * ```ts
 * const arg: ITagDefinition = {
 *   name: 'arg',
 *   syntax: 'parameter',
 *   placements: ['block'],
 *   standards: ['jsdoc'],
 *   canonical: 'param',
 * };
 * ```
 *
 * @public
 */
export interface ITagDefinition {
  /** The name without `@`, for example `param`. */
  readonly name: string;
  /** How the parser reads the content. */
  readonly syntax: TTagSyntax;
  /** Where the tag can stand. */
  readonly placements: readonly TTagPlacement[];
  /** The standards that define the tag. */
  readonly standards: readonly TTagStandard[];
  /** The main tag of an alias, for example `returns` for `return`. */
  readonly canonical?: string;
}

/**
 * @summary The syntax that a reference was written in.
 * @description
 * `javadoc` is the tsdocurator form (`@scope/pkg/path:Class#member(Type)`). `tsdoc` and
 * `jsdoc` are the other forms that the parser converts. `url` is a web address.
 * @public
 */
export type TReferenceSyntax = (typeof REFERENCE_SYNTAX)[keyof typeof REFERENCE_SYNTAX];

/**
 * @summary A reference to a symbol, a module or a web page, from a `{@link}` or a `@see`.
 *
 * @description
 * The parser reads the reference text into parts. It does not resolve the reference to a
 * symbol: the linker does that with the type checker (milestone M4). The parts follow the
 * Javadoc form of section 7.1 of `docs/ARCHITECTURE.md`:
 *
 * ```text
 *   @scope/pkg/path : Outer.Inner # member ( Type, Type )
 *   \_ importPath _/   \_ path _/   \_ member / parameters
 * ```
 *
 * A TSDoc or JSDoc reference gets the same parts, so the linker reads all three forms in
 * the same way. {@linkcode formatReference} writes the parts back in the Javadoc form.
 *
 * @example
 * Example 1: A member of a class in another module
 * ```ts
 * parseReference('@strata/core/collections:PriorityQueue#enqueue(T)').reference;
 * // { syntax: 'javadoc', importPath: '@strata/core/collections',
 * //   path: ['PriorityQueue'], member: 'enqueue', parameters: ['T'], ... }
 * ```
 *
 * @example
 * Example 2: A TSDoc reference with an overload index
 * ```ts
 * parseReference('@strata/core!PriorityQueue#enqueue:member(1)').reference;
 * // { syntax: 'tsdoc', importPath: '@strata/core', path: ['PriorityQueue'],
 * //   member: 'enqueue', overloadIndex: 1, ... }
 * ```
 *
 * @public
 */
export interface IReference {
  /** The syntax that the reference was written in. */
  readonly syntax: TReferenceSyntax;
  /** The reference as written. */
  readonly text: string;
  /** The place of the reference in the source text. */
  readonly range: ISourceRange;
  /** The web address, for a `url` reference. */
  readonly url?: string;
  /** The module specifier, for example `@strata/core/collections` or `node:fs`. */
  readonly importPath?: string;
  /** The names from the outermost to the innermost, for example `['Outer', 'Inner']`. */
  readonly path: readonly string[];
  /** The member after `#`. */
  readonly member?: string;
  /** The parameter types that pick one overload, as in Javadoc. */
  readonly parameters?: readonly string[];
  /** The overload number of a TSDoc selector such as `:member(1)`. */
  readonly overloadIndex?: number;
}

/**
 * @summary A run of plain text.
 * @description The text can have line breaks. Markdown in it is kept as written.
 * @public
 */
export interface ITextNode {
  /** The kind of the node. Always `text`. */
  readonly kind: 'text';
  /** The text, with escape characters removed. */
  readonly text: string;
  /** The place of the text in the source. */
  readonly range: ISourceRange;
}

/**
 * @summary Code between backticks, such as `` `value` ``.
 * @description The parser does not look for tags in a code span.
 * @public
 */
export interface ICodeSpanNode {
  /** The kind of the node. Always `codeSpan`. */
  readonly kind: 'codeSpan';
  /** The code between the backticks. */
  readonly code: string;
  /** The place of the code span in the source, with its backticks. */
  readonly range: ISourceRange;
}

/**
 * @summary A block of code.
 * @description
 * A fenced block (between lines of three or more backticks or tildes) has `fenced: true`.
 * `info` is the text after the opening fence, for example `ts file=main.ts`, and
 * `language` is its first word. A JSDoc `@example` with no fence gives a block with
 * `fenced: false`. The parser does not look for tags in a code block.
 * @public
 */
export interface ICodeFenceNode {
  /** The kind of the node. Always `codeFence`. */
  readonly kind: 'codeFence';
  /** `true` for code between fence lines, `false` for a JSDoc `@example` with no fence. */
  readonly fenced: boolean;
  /** The text after the opening fence, for example `ts file=main.ts`. Empty when there is none. */
  readonly info: string;
  /** The first word of `info`, for example `ts`. Empty when there is none. */
  readonly language: string;
  /** The lines of code, with no fence lines. */
  readonly code: string;
  /** The white space before the opening fence, for a block in a list item. Not there when there is none. */
  readonly indent?: string;
  /** The place of the block in the source, with its fence lines. */
  readonly range: ISourceRange;
}

/**
 * @summary An inline tag, such as `{@link Foo the foo}` or `{@code x}`.
 *
 * @description
 * `name` is the tag name as written and `canonicalName` is the main name from the tag
 * registry. `content` is the text after the name, as written. For a tag with the
 * `reference` syntax, `reference` holds the parsed reference and `label` the text after
 * it, when there is one.
 *
 * @example
 * Example 1: A link with a label
 * ```ts
 * // {@link PriorityQueue#peek the first value}
 * // name: 'link', reference.member: 'peek', label: 'the first value'
 * ```
 *
 * @example
 * Example 2: A TSDoc link with a pipe
 * ```ts
 * // {@link Foo | the foo}
 * // reference.path: ['Foo'], label: 'the foo'
 * ```
 *
 * @public
 */
export interface IInlineTagNode {
  /** The kind of the node. Always `inlineTag`. */
  readonly kind: 'inlineTag';
  /** The tag name as written, without `@`. */
  readonly name: string;
  /** The main name from the tag registry. The same as `name` for an unknown tag. */
  readonly canonicalName: string;
  /** The text after the name, with no white space at the start or the end. */
  readonly content: string;
  /** The parsed reference, for a tag with the `reference` syntax. */
  readonly reference?: IReference;
  /** The text after the reference, for a tag with the `reference` syntax. */
  readonly label?: string;
  /** The place of the tag in the source, from the open brace to the close brace. */
  readonly range: ISourceRange;
  /** The place of `@` and the name in the source. */
  readonly nameRange: ISourceRange;
}

/**
 * @summary One node of inline content.
 * @description A union of the four inline node shapes. Use `kind` to tell them apart.
 * @public
 */
export type TInlineNode = ITextNode | ICodeSpanNode | ICodeFenceNode | IInlineTagNode;

/**
 * @summary A type expression between braces, such as the `{string}` of `@param {string} x`.
 * @description `text` is the expression without the braces.
 * @public
 */
export interface ITypeExpression {
  /** The expression without the braces. */
  readonly text: string;
  /** The place of the expression in the source, with its braces. */
  readonly range: ISourceRange;
}

/**
 * @summary The name part of a `@param`, `@property`, `@template` or `@typedef` tag.
 * @description
 * A name in brackets, such as `[x=0]`, is optional and can have a default value. `name`
 * can have dots, for example `options.timeout`.
 * @public
 */
export interface ITagName {
  /** The name, without brackets or a default value. */
  readonly name: string;
  /** `true` when the name is in brackets. */
  readonly optional: boolean;
  /** The text after `=` inside the brackets, when there is one. */
  readonly defaultValue?: string;
  /** The place of the name in the source, with its brackets. */
  readonly range: ISourceRange;
}

/**
 * @summary A block tag and its content, such as `@param {string} name The name.`
 *
 * @description
 * `known` is `false` when the tag registry has no definition of the name. The parser then
 * reads the content as text and reports an `unknown-tag` diagnostic. The other optional
 * members depend on the syntax of the tag: `type` for a type expression, `parameter` for a
 * name, `reference` for a `@see`, and `title` for an `@example`. `content` is the rest of
 * the tag.
 *
 * @example
 * Example 1: A parameter
 * ```ts
 * // @param {number} [x=0] The phase.
 * // type.text: 'number', parameter: { name: 'x', optional: true, defaultValue: '0' }
 * ```
 *
 * @example
 * Example 2: An example with a title
 * ```ts
 * // @example
 * // Example 1: The default
 * // ```ts
 * // run();
 * // ```
 * // title: 'Example 1: The default', content: [codeFence]
 * ```
 *
 * @public
 */
export interface IBlockTagNode {
  /** The kind of the node. Always `blockTag`. */
  readonly kind: 'blockTag';
  /** The tag name as written, without `@`. */
  readonly name: string;
  /** The main name from the tag registry. The same as `name` for an unknown tag. */
  readonly canonicalName: string;
  /** `false` when the tag registry has no definition of the name. */
  readonly known: boolean;
  /** The type expression, for the syntaxes that accept one. */
  readonly type?: ITypeExpression;
  /** The name part, for the `parameter`, `type-parameter` and `typedef` syntaxes. */
  readonly parameter?: ITagName;
  /** The parsed reference, for the `reference` syntax. */
  readonly reference?: IReference;
  /** The title, for the `example` syntax. */
  readonly title?: string;
  /** The rest of the tag, as inline nodes. */
  readonly content: readonly TInlineNode[];
  /** The place of the tag in the source, from `@` to the end of its content. */
  readonly range: ISourceRange;
  /** The place of `@` and the name in the source. */
  readonly nameRange: ISourceRange;
}

/**
 * @summary One parsed doc comment.
 * @description
 * `body` is the inline content before the first block tag: the main description in
 * Javadoc. `blocks` holds the block tags in the order they were written. `range` covers
 * the comment from `/**` to the closing delimiter.
 * @public
 */
export interface IDocComment {
  /** The kind of the node. Always `docComment`. */
  readonly kind: 'docComment';
  /** The inline content before the first block tag. */
  readonly body: readonly TInlineNode[];
  /** The block tags, in the order they were written. */
  readonly blocks: readonly IBlockTagNode[];
  /** The place of the comment in the source, with its delimiters. */
  readonly range: ISourceRange;
}

/**
 * @summary The code of a problem that the parser found.
 * @description
 * | Code                  | Severity | Problem                                               |
 * | --------------------- | -------- | ----------------------------------------------------- |
 * | `not-a-doc-comment`   | error    | The text does not start with `/**` and end with the closing delimiter |
 * | `unknown-tag`         | warning  | The tag registry has no definition of the tag        |
 * | `wrong-placement`     | warning  | A block tag stands inline, or an inline tag stands as a block |
 * | `unclosed-inline-tag` | error    | A `{@` has no matching `}`                            |
 * | `unclosed-code-fence` | warning  | A code fence has no closing fence                     |
 * | `unclosed-type`       | error    | A `{` of a type expression has no matching `}`        |
 * | `missing-name`        | error    | A `@param`, `@template` or `@typedef` has no name     |
 * | `unexpected-content`  | warning  | A modifier tag, such as `@public`, has content        |
 * | `malformed-reference` | warning  | The text of a reference does not match its syntax     |
 * | `misplaced-overview`  | warning  | A comment of a symbol has a tag for a file, such as `@fileoverview` (the extractor finds it) |
 * | `hidden-comment`      | warning  | The comment of an overloaded function is on its implementation (the extractor finds it) |
 * @public
 */
export type TDocDiagnosticCode =
  | 'not-a-doc-comment'
  | 'unknown-tag'
  | 'wrong-placement'
  | 'unclosed-inline-tag'
  | 'unclosed-code-fence'
  | 'unclosed-type'
  | 'missing-name'
  | 'unexpected-content'
  | 'malformed-reference'
  | 'misplaced-overview'
  | 'hidden-comment';

/**
 * @summary A problem that the parser found in a comment.
 * @description
 * The parser does not throw. It reports each problem and continues, so one bad tag does
 * not hide the rest of the comment.
 * @public
 */
export interface IDocDiagnostic {
  /** The kind of problem. */
  readonly code: TDocDiagnosticCode;
  /** `error` when the parser had to guess, `warning` when the result is still usable. */
  readonly severity: 'error' | 'warning';
  /** The text for the user. */
  readonly message: string;
  /** The place of the problem in the source. */
  readonly range: ISourceRange;
}
