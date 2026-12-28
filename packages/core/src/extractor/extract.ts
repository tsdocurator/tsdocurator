/**
 * @fileoverview
 * @summary The extractor: reads the symbols of one TypeScript program with its type checker.
 * @description
 * {@linkcode extractProgram} is step 4 of the pipeline (section 5 of `docs/ARCHITECTURE.md`).
 * It gets the TypeScript module of the project and a program that type-checked with no
 * errors, and reads every source file of the project:
 *
 * ```text
 *   source file --checker.getExportsOfModule--> exports --> symbol --> declarations
 *        |                                                     |
 *        +--> re-export statements                             +--> kind, modifiers, signatures,
 *        +--> file overview comment                                 type, members, decorators, doc
 * ```
 *
 * The extractor reads types as the source writes them. For a type that the source does
 * not write, it asks the checker. A JSDoc type in a JavaScript file counts as written.
 *
 * The module gets the `ts` module as an argument, so `@tsdocurator/core` does not depend on
 * one TypeScript version: the program package loads the project's own TypeScript.
 *
 * @example
 * Extract a program
 * ```ts
 * const contents = extractProgram(ts, program, { projectDir: '/repo/packages/core' });
 * Object.keys(contents.symbols).length;
 * ```
 *
 * @see [Section 5: Pipeline](/docs/ARCHITECTURE.md)
 * @author MathAid
 */

import type * as TS from 'typescript';

import { parseDocComment } from '../doctree/parser.ts';
import type { TagRegistry } from '../doctree/tags.ts';
import type { IBlockTagNode, IDocComment, IDocDiagnostic, TInlineNode } from '../doctree/types.ts';
import type {
  IDecoratorUsage,
  IDocProblem,
  IExportEntry,
  IHeritage,
  ILinkResolution,
  IModuleExtraction,
  IParameter,
  IProjectExtraction,
  IReexport,
  ISignature,
  ISourceLocation,
  ITypeData,
  ITypeParameter,
  ITypeReference,
  ITypeText,
  TModifier,
  TSymbolId,
  TSymbolKind,
} from '../model/types.ts';
import { evaluate } from './evaluate.ts';

/**
 * @summary The options of {@linkcode extractProgram}.
 * @public
 */
export interface IExtractOptions {
  /** The folder of the project config. Only files in this folder belong to the project. */
  readonly projectDir: string;
  /** The tag definitions for the doc comments. Default: the standard tags. */
  readonly registry?: TagRegistry;
  /** Also read the top-level declarations that no module exports. Default: `false`. */
  readonly includeNonExported?: boolean;
}

/**
 * @summary The part of an {@linkcode IProjectExtraction} that the extractor makes.
 * @description The program package adds the project path, the TypeScript version, the status and the compile errors.
 * @public
 */
export type TProgramContents = Pick<IProjectExtraction, 'modules' | 'symbols' | 'docProblems'>;

/**
 * @summary The state of one extraction.
 */
interface IContext {
  /** The TypeScript module of the project. */
  readonly ts: typeof TS;
  /** The type checker of the program. */
  readonly checker: TS.TypeChecker;
  /** The program. */
  readonly program: TS.Program;
  /** The folder of the project config, with `/` separators and a `/` at the end. */
  readonly root: string;
  /** The tag definitions for the doc comments. */
  readonly registry: TagRegistry | undefined;
  /** The symbols found so far, by id. */
  readonly symbols: Map<TSymbolId, ITypeData>;
  /** The ids that the extractor has started, so a cycle does not loop. */
  readonly started: Set<TSymbolId>;
  /** The doc comment problems found so far. */
  readonly docProblems: IDocProblem[];
  /** What the checker found for each link tag, by file name and source offset (`file#offset`). */
  readonly checkerLinks: Map<string, ICheckerTarget>;
  /** The comments parsed so far, by file name and start offset, so a comment is parsed once and its problems are kept once. */
  readonly comments: Map<string, IDocComment>;
  /** The start of the comment that describes each file, by file name. `undefined` when a file has none. */
  readonly overviews: Map<string, number | undefined>;
}

/**
 * @summary What the checker found for one name: a project symbol or an outside declaration.
 */
interface ICheckerTarget {
  /** The symbol, when the project declares it. */
  readonly target?: TSymbolId;
  /** The package path of the declaration, when it is outside the project. */
  readonly external?: string;
  /** The provisional id of a declaration in another project of the workspace, with an absolute path. */
  readonly foreign?: string;
}

/**
 * @summary The order of the modifiers in a symbol, the order of the {@linkcode TModifier} type.
 * @type {readonly TModifier[]}
 */
const MODIFIER_ORDER: readonly TModifier[] = [
  'private',
  'protected',
  'public',
  'static',
  'readonly',
  'abstract',
  'async',
  'exported',
];

/**
 * @summary The tags that mark a doc comment as the overview of a file.
 * @type {RegExp}
 */
const OVERVIEW_TAG = /@(?:fileoverview|file|overview|module|packageDocumentation)\b/;

/**
 * @summary Turns a file name into a path relative to the project, with `/` separators.
 * @param {IContext} context The extraction state.
 * @param {string} fileName The file name from the program.
 * @returns {string} The relative path.
 */
function relative(context: IContext, fileName: string): string {
  const normal = fileName.replace(/\\/g, '/');
  return normal.startsWith(context.root) ? normal.slice(context.root.length) : normal;
}

/**
 * @summary Tells if a source file belongs to the project and is not a declaration file.
 * @param {IContext} context The extraction state.
 * @param {TS.SourceFile} file The file.
 * @returns {boolean} `true` for a source file in the folder of the project.
 */
function inProject(context: IContext, file: TS.SourceFile): boolean {
  const name = file.fileName.replace(/\\/g, '/');
  return (
    !file.isDeclarationFile &&
    name.startsWith(context.root) &&
    !name.slice(context.root.length).split('/').includes('node_modules')
  );
}

/**
 * @summary Returns the place of a node in its file.
 * @param {IContext} context The extraction state.
 * @param {TS.Node} node The node.
 * @returns {ISourceLocation} The file, line and column.
 */
function locationOf(context: IContext, node: TS.Node): ISourceLocation {
  const file = node.getSourceFile();
  const { line, character } = file.getLineAndCharacterOfPosition(node.getStart(file));
  return { file: relative(context, file.fileName), line: line + 1, column: character + 1 };
}

/**
 * @summary Returns the name of a declaration as the model writes it.
 * @description
 * An identifier or a `#private` name is kept as written. A string name that is not an
 * identifier is quoted. A computed name keeps its brackets. A declaration with no name,
 * such as `export default function () {}`, is `default`.
 * @param {IContext} context The extraction state.
 * @param {TS.Declaration} declaration The declaration.
 * @returns {string} The name.
 */
function nameOf(context: IContext, declaration: TS.Declaration): string {
  const { ts } = context;
  if (ts.isConstructorDeclaration(declaration)) {
    return 'constructor';
  }
  const name = ts.getNameOfDeclaration(declaration);
  if (name === undefined) {
    return 'default';
  }
  if (ts.isIdentifier(name) || ts.isPrivateIdentifier(name)) {
    return name.text;
  }
  if (ts.isStringLiteral(name) || ts.isNumericLiteral(name)) {
    return /^[\p{ID_Start}$_][\p{ID_Continue}$]*$/u.test(name.text)
      ? name.text
      : JSON.stringify(name.text);
  }
  return name.getText();
}

/**
 * @summary Tells if a class member is static.
 * @param {IContext} context The extraction state.
 * @param {TS.Declaration} declaration The member.
 * @returns {boolean} `true` for a static member.
 */
function isStatic(context: IContext, declaration: TS.Declaration): boolean {
  return (context.ts.getCombinedModifierFlags(declaration) & context.ts.ModifierFlags.Static) !== 0;
}

/**
 * @summary Returns the id of a declaration: its file, the names of its parents and its name.
 * @description
 * Instance members follow `#`. Static members, namespace members and enum members follow `.`.
 * A parameter property belongs to its class.
 * @param {IContext} context The extraction state.
 * @param {TS.Declaration} declaration The declaration.
 * @returns {TSymbolId} The id.
 */
function idOf(context: IContext, declaration: TS.Declaration): TSymbolId {
  const { ts } = context;
  const name = nameOf(context, declaration);
  const parent = declaration.parent;
  // A variable sits in a declaration list, in a statement, in the block of its namespace.
  const container = ts.isVariableDeclaration(declaration) ? parent.parent.parent : parent;
  if (ts.isParameter(declaration) && ts.isConstructorDeclaration(parent)) {
    return `${idOf(context, parent.parent)}#${name}`;
  }
  if (ts.isEnumMember(declaration) && ts.isEnumDeclaration(parent)) {
    return `${idOf(context, parent)}.${name}`;
  }
  if (ts.isClassLike(parent) || ts.isInterfaceDeclaration(parent)) {
    return `${idOf(context, parent)}${isStatic(context, declaration) ? '.' : '#'}${name}`;
  }
  const owner = ts.isTypeLiteralNode(parent) ? literalOwner(context, parent) : undefined;
  if (owner !== undefined) {
    return `${idOf(context, owner)}#${name}`;
  }
  if (ts.isModuleBlock(container)) {
    return `${idOf(context, container.parent)}.${name}`;
  }
  return `${relative(context, declaration.getSourceFile().fileName)}:${name}`;
}

/**
 * @summary Finds the declaration whose type is an object type: `commands: { … }` or `type Options = { … }`.
 * @description
 * Parentheses and `Readonly<…>` do not change the members, so the function looks through them.
 * The object type of a parameter, or one in a union or an array, has no such declaration.
 * @param {IContext} context The extraction state.
 * @param {TS.TypeLiteralNode} literal The object type.
 * @returns {TS.Declaration | undefined} A property, a parameter property or a type alias, or `undefined`.
 */
function literalOwner(context: IContext, literal: TS.TypeLiteralNode): TS.Declaration | undefined {
  const { ts } = context;
  let node: TS.Node = literal.parent;
  while (ts.isParenthesizedTypeNode(node) || isReadonlyType(context, node)) {
    node = node.parent;
  }
  return ts.isTypeAliasDeclaration(node) ||
    ts.isPropertySignature(node) ||
    ts.isPropertyDeclaration(node) ||
    (ts.isParameter(node) && ts.isConstructorDeclaration(node.parent))
    ? node
    : undefined;
}

/**
 * @summary Tells if a type is `Readonly<…>`.
 * @param {IContext} context The extraction state.
 * @param {TS.Node} node The type.
 * @returns {boolean} `true` for `Readonly` with one type argument.
 */
function isReadonlyType(context: IContext, node: TS.Node): node is TS.TypeReferenceNode {
  return (
    context.ts.isTypeReferenceNode(node) &&
    node.typeName.getText() === 'Readonly' &&
    node.typeArguments?.length === 1
  );
}

/**
 * @summary Returns the members of an object type that is the type of a declaration.
 * @param {IContext} context The extraction state.
 * @param {TS.TypeNode | undefined} type The written type of the declaration.
 * @returns {readonly TS.TypeElement[]} The members, or an empty list for another type.
 */
function literalMembers(
  context: IContext,
  type: TS.TypeNode | undefined,
): readonly TS.TypeElement[] {
  const { ts } = context;
  let node = type;
  while (node !== undefined) {
    if (ts.isTypeLiteralNode(node)) {
      return node.members;
    }
    node = ts.isParenthesizedTypeNode(node)
      ? node.type
      : isReadonlyType(context, node)
        ? node.typeArguments?.[0]
        : undefined;
  }
  return [];
}

/**
 * @summary Parses the doc comment that comes directly before a declaration.
 * @description
 * The comment of a variable is on its `const`, `let` or `var` statement. When there are
 * several doc comments, the last one is the comment of the declaration. The comment that describes
 * the file is not the comment of a declaration, also when nothing stands between the two.
 * @param {IContext} context The extraction state.
 * @param {TS.Node} node The declaration.
 * @returns {IDocComment | undefined} The parsed comment, or `undefined`.
 */
function docOf(context: IContext, node: TS.Node): IDocComment | undefined {
  const { ts } = context;
  const comments = ts.getJSDocCommentsAndTags(node).filter((entry) => ts.isJSDoc(entry));
  const comment = comments[comments.length - 1];
  const file = node.getSourceFile();
  if (comment === undefined || comment.pos === overviewStart(context, file)) {
    return undefined;
  }
  const doc = parseComment(context, file, comment.pos, comment.end, comment);
  const placed = withoutOverviewTag(context, doc, file);
  if (placed !== doc) {
    context.comments.set(`${file.fileName}#${comment.pos}`, placed);
  }
  return placed;
}

/**
 * @summary Moves the text of an overview tag to the description, for a comment that describes a symbol, and reports the tag.
 * @description
 * A comment such as `@fileoverview A backend for files.` above a class is a mistake, because the
 * file has another comment for that. The pages have no place for the tag, so the text would be lost.
 * @param {IContext} context The extraction state.
 * @param {IDocComment} doc The comment of a symbol.
 * @param {TS.SourceFile} file The file of the comment.
 * @returns {IDocComment} The same comment when it has no such tag, or a new one.
 */
function withoutOverviewTag(context: IContext, doc: IDocComment, file: TS.SourceFile): IDocComment {
  const tag = doc.blocks.find((block) => OVERVIEW_TAG.test(`@${block.canonicalName}`));
  if (tag === undefined) {
    return doc;
  }
  addProblem(context, file, {
    code: 'misplaced-overview',
    severity: 'warning',
    message: `The tag "@${tag.name}" describes a file, and this comment describes a symbol. The docs show the text as the description of the symbol. Remove the tag.`,
    range: tag.nameRange,
  });
  const separator: readonly TInlineNode[] =
    doc.body.length === 0 || tag.content.length === 0
      ? []
      : [{ kind: 'text', text: '\n\n', range: tag.nameRange }];
  return {
    ...doc,
    body: [...doc.body, ...separator, ...tag.content],
    blocks: doc.blocks.filter((block) => block !== tag),
  };
}

/**
 * @summary Finds the comment of a function or a method that can have overloads.
 * @description
 * A caller sees the overloads, and not the implementation. So the comment is the one of the first
 * overload. When no overload has a comment, it is the one of the implementation. When an overload
 * has a comment, no page shows the one of the implementation, so the extractor reports it. The tag
 * `@internal` says that this is on purpose.
 * @param {IContext} context The extraction state.
 * @param {readonly TS.Declaration[]} declarations The overloads and the implementation, or one declaration.
 * @returns {IDocComment | undefined} The comment, or `undefined`.
 */
function overloadedDocOf(
  context: IContext,
  declarations: readonly TS.Declaration[],
): IDocComment | undefined {
  const [first] = declarations;
  const implementation = declarations.find(
    (declaration) => 'body' in declaration && declaration.body !== undefined,
  );
  const own = first === undefined ? undefined : docOf(context, first);
  if (implementation === undefined || implementation === first) {
    return own;
  }
  const hidden = docOf(context, implementation);
  if (
    hidden === undefined ||
    declarations.every((each) => each === implementation || docOf(context, each) === undefined)
  ) {
    return hidden ?? own;
  }
  if (!hidden.blocks.some((block) => block.canonicalName === 'internal')) {
    addProblem(context, implementation.getSourceFile(), {
      code: 'hidden-comment',
      severity: 'warning',
      message:
        'This comment is on the implementation of an overloaded function, and the docs show only its overloads. Move the text to an overload, or add "@internal".',
      range: hidden.range,
    });
  }
  return own;
}

/**
 * @summary Keeps a problem of a comment, with its line and its column.
 * @param {IContext} context The extraction state.
 * @param {TS.SourceFile} file The file of the comment.
 * @param {IDocDiagnostic} diagnostic The problem. Its range is an offset in the file.
 * @returns {void}
 */
function addProblem(context: IContext, file: TS.SourceFile, diagnostic: IDocDiagnostic): void {
  const { line, character } = file.getLineAndCharacterOfPosition(diagnostic.range.start);
  context.docProblems.push({
    diagnostic,
    file: relative(context, file.fileName),
    line: line + 1,
    column: character + 1,
  });
}

/**
 * @summary Parses one doc comment of a file, keeps its problems, and records what the checker finds for its links.
 * @description
 * When the TypeScript node of the comment is given, the checker resolves each `{@link}`,
 * `{@linkcode}`, `{@linkplain}` and `@see` name of it, and the result is kept by source
 * offset for {@linkcode linksOf}.
 * @param {IContext} context The extraction state.
 * @param {TS.SourceFile} file The file.
 * @param {number} start The offset of `/**`.
 * @param {number} end The offset after the closing delimiter.
 * @param {TS.JSDoc} [node] The TypeScript node of the comment.
 * @returns {IDocComment} The parsed comment.
 */
function parseComment(
  context: IContext,
  file: TS.SourceFile,
  start: number,
  end: number,
  node?: TS.JSDoc,
): IDocComment {
  const key = `${file.fileName}#${start}`;
  const parsed = context.comments.get(key);
  if (parsed !== undefined) {
    return parsed;
  }
  if (node !== undefined) {
    recordCheckerLinks(context, file, node);
  }
  const result = parseDocComment(file.text, {
    start,
    end,
    ...(context.registry === undefined ? {} : { registry: context.registry }),
  });
  for (const diagnostic of result.diagnostics) {
    addProblem(context, file, diagnostic);
  }
  context.comments.set(key, result.comment);
  return result.comment;
}

/**
 * @summary Resolves a declaration to a project symbol id or an outside package path.
 * @description Parameters and type parameters are not symbols of the model, so they give nothing.
 * @param {IContext} context The extraction state.
 * @param {TS.Symbol | undefined} symbol The symbol that the checker found.
 * @returns {ICheckerTarget | undefined} The target, or `undefined`.
 */
function targetOf(context: IContext, symbol: TS.Symbol | undefined): ICheckerTarget | undefined {
  const { ts } = context;
  if (symbol === undefined) {
    return undefined;
  }
  const declaration = resolveAlias(context, symbol).declarations?.[0];
  if (
    declaration === undefined ||
    ts.isSourceFile(declaration) ||
    ts.isTypeParameterDeclaration(declaration) ||
    (ts.isParameter(declaration) && !ts.isConstructorDeclaration(declaration.parent))
  ) {
    return undefined;
  }
  if (inProject(context, declaration.getSourceFile())) {
    return { target: idOf(context, declaration) };
  }
  const external = externalOf(context, declaration);
  // A declaration outside node_modules is in another project of the workspace, such as a
  // package that a development condition resolves to its source.
  return declaration.getSourceFile().fileName.includes('/node_modules/')
    ? { external }
    : { external, foreign: idOf(context, declaration) };
}

/**
 * @summary Asks the checker for the target of each link and `@see` name in a TypeScript doc comment.
 * @param {IContext} context The extraction state.
 * @param {TS.SourceFile} file The file of the comment.
 * @param {TS.JSDoc} comment The TypeScript node of the comment.
 */
function recordCheckerLinks(context: IContext, file: TS.SourceFile, comment: TS.JSDoc): void {
  const { ts, checker } = context;
  const resolveName = (
    name: TS.EntityName | TS.JSDocMemberName | undefined,
  ): TS.Symbol | undefined =>
    name === undefined
      ? undefined
      : checker.getSymbolAtLocation(ts.isJSDocMemberName(name) ? name.right : name);
  const visit = (node: TS.Node): void => {
    let name: TS.EntityName | TS.JSDocMemberName | undefined;
    if (ts.isJSDocLink(node) || ts.isJSDocLinkCode(node) || ts.isJSDocLinkPlain(node)) {
      name = node.name;
    } else if (ts.isJSDocSeeTag(node)) {
      name = node.name?.name;
    }
    if (name !== undefined) {
      const target = targetOf(context, resolveName(name));
      if (target !== undefined) {
        context.checkerLinks.set(`${file.fileName}#${node.pos}`, target);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(comment);
}

/**
 * @summary Lists the references of doc comments, with what the checker found for each one.
 * @description
 * A reference is an inline tag with the `reference` syntax that has content, such as
 * `{@link Foo}`, or a block tag with a parsed reference, such as `@see Foo`.
 * @param {IContext} context The extraction state.
 * @param {TS.SourceFile} file The file of the comments.
 * @param {ReadonlyArray<IDocComment | undefined>} docs The parsed comments.
 * @returns {ILinkResolution[]} The references, in source order.
 */
function linksOf(
  context: IContext,
  file: TS.SourceFile,
  docs: ReadonlyArray<IDocComment | undefined>,
): ILinkResolution[] {
  const links: ILinkResolution[] = [];
  const add = (at: number, text: string): void => {
    const { line, character } = file.getLineAndCharacterOfPosition(at);
    const found = context.checkerLinks.get(`${file.fileName}#${at}`);
    links.push({
      at,
      file: relative(context, file.fileName),
      line: line + 1,
      column: character + 1,
      text,
      ...(found?.target === undefined ? {} : { target: found.target }),
      ...(found?.external === undefined ? {} : { external: found.external }),
      ...(found?.foreign === undefined ? {} : { foreign: found.foreign }),
    });
  };
  const inline = (nodes: readonly TInlineNode[]): void => {
    for (const node of nodes) {
      if (
        node.kind === 'inlineTag' &&
        node.content !== '' &&
        isReferenceTag(context, node.canonicalName)
      ) {
        add(node.range.start, node.reference?.text ?? node.content);
      }
    }
  };
  const block = (tag: IBlockTagNode): void => {
    if (tag.reference !== undefined) {
      add(tag.range.start, tag.reference.text);
    }
    inline(tag.content);
  };
  for (const doc of docs) {
    if (doc !== undefined) {
      inline(doc.body);
      doc.blocks.forEach(block);
    }
  }
  return links.sort((a, b) => a.at - b.at);
}

/**
 * @summary Tells if a tag has the `reference` syntax, such as `link`, `linkcode`, `see` or `inheritDoc`.
 * @param {IContext} context The extraction state.
 * @param {string} name The main name of the tag.
 * @returns {boolean} `true` for a tag whose content is a reference.
 */
function isReferenceTag(context: IContext, name: string): boolean {
  const definition = context.registry?.get(name);
  return definition !== undefined
    ? definition.syntax === 'reference'
    : ['link', 'linkcode', 'linkplain', 'value', 'inheritDoc', 'see', 'canonical'].includes(name);
}

/**
 * @summary Lists the names in a written type node that the checker resolves.
 * @description
 * The names are type references (`Foo<T>`), `extends` and `implements` expressions, and
 * `typeof` queries. The offsets are relative to the start of `root`.
 * @param {IContext} context The extraction state.
 * @param {TS.Node} root The written type node.
 * @returns {ITypeReference[]} The resolved names, in source order.
 */
function referencesOf(context: IContext, root: TS.Node): ITypeReference[] {
  const { ts, checker } = context;
  const file = root.getSourceFile();
  const base = root.getStart(file);
  const found: ITypeReference[] = [];
  const add = (name: TS.Node): void => {
    const target = targetOf(context, checker.getSymbolAtLocation(name));
    if (target !== undefined) {
      found.push({ start: name.getStart(file) - base, end: name.getEnd() - base, ...target });
    }
  };
  const visit = (node: TS.Node): void => {
    if (ts.isTypeReferenceNode(node)) {
      add(node.typeName);
    } else if (ts.isExpressionWithTypeArguments(node)) {
      add(node.expression);
    } else if (ts.isTypeQueryNode(node)) {
      add(node.exprName);
    }
    ts.forEachChild(node, visit);
  };
  visit(root);
  return found;
}

/**
 * @summary Makes a written type text with its references.
 * @param {IContext} context The extraction state.
 * @param {TS.Node} node The written type node.
 * @returns {ITypeText} The text, marked as written, with the references when there are any.
 */
function writtenType(context: IContext, node: TS.Node): ITypeText {
  const { text, placeOf } = withoutComments(context, node);
  const references = referencesOf(context, node).map((reference) => ({
    ...reference,
    start: placeOf(reference.start),
    end: placeOf(reference.end),
  }));
  return {
    text,
    written: true,
    ...(references.length === 0 ? {} : { references }),
  };
}

/**
 * @summary The text of a type with no comments.
 */
interface ICleanText {
  /** The text. */
  readonly text: string;
  /** Returns the place in `text` of a place in the text as written. */
  readonly placeOf: (offset: number) => number;
}

/**
 * @summary Returns the text of a type without the comments in it.
 * @description
 * The members of an object type have comments. A page shows them with the members, and not in
 * the middle of the type. The comments are between the tokens, so a `//` in a string stays.
 * @param {IContext} context The extraction state.
 * @param {TS.Node} node The type.
 * @returns {ICleanText} The text, and the function for the places of the references.
 */
function withoutComments(context: IContext, node: TS.Node): ICleanText {
  const file = node.getSourceFile();
  const start = node.getStart(file);
  const text = node.getText(file);
  if (!/\/[/*]/.test(text)) {
    return { text, placeOf: (offset) => offset };
  }
  const gaps: Array<readonly [from: number, to: number, space: string]> = [];
  const visit = (each: TS.Node): void => {
    // A doc comment is a node, and it is also in the gap before the next token.
    if (context.ts.isJSDoc(each)) {
      return;
    }
    const children = each.getChildren(file);
    if (children.length > 0) {
      children.forEach(visit);
      return;
    }
    const from = Math.max(each.getFullStart(), start);
    const to = each.getStart(file);
    const gap = file.text.slice(from, to);
    if (to > from && /\/[/*]/.test(gap)) {
      const line = gap.lastIndexOf('\n');
      gaps.push([
        from - start,
        to - start,
        line < 0 ? ' ' : `\n${/^[ \t]*/.exec(gap.slice(line + 1))?.[0] ?? ''}`,
      ]);
    }
  };
  node.getChildren(file).forEach(visit);
  let clean = '';
  let last = 0;
  for (const [from, to, space] of gaps) {
    clean += text.slice(last, from) + space;
    last = to;
  }
  return {
    text: clean + text.slice(last),
    placeOf: (offset) =>
      gaps.reduce(
        (place, [from, to, space]) => (to <= offset ? place - (to - from) + space.length : place),
        offset,
      ),
  };
}

/**
 * @summary Returns the text of a declaration up to its body, as written.
 * @description
 * The text has the modifiers but not the decorators. For a class, an interface, an enum
 * or a namespace, the text ends before `{`. For a function, it ends before the body. For
 * other declarations, it is the whole declaration with no `;` at the end.
 * @param {IContext} context The extraction state.
 * @param {TS.Node} node The declaration.
 * @returns {string} The text.
 */
function headerOf(context: IContext, node: TS.Node): string {
  const { ts } = context;
  const file = node.getSourceFile();
  let start = node.getStart(file);
  const decorators = ts.canHaveDecorators(node) ? (ts.getDecorators(node) ?? []) : [];
  const lastDecorator = decorators[decorators.length - 1];
  if (lastDecorator !== undefined) {
    start = lastDecorator.end + (/^\s*/.exec(file.text.slice(lastDecorator.end))?.[0].length ?? 0);
  }
  if (ts.isExportAssignment(node)) {
    return 'default';
  }
  let end = node.end;
  if (ts.isVariableDeclaration(node)) {
    const flags = ts.getCombinedNodeFlags(node);
    const keyword =
      (flags & ts.NodeFlags.Const) !== 0
        ? 'const'
        : (flags & ts.NodeFlags.Let) !== 0
          ? 'let'
          : 'var';
    const typeEnd = node.type?.end ?? node.name.end;
    return `${keyword} ${file.text.slice(node.name.getStart(file), typeEnd)}`;
  }
  if ((ts.isPropertyDeclaration(node) || ts.isParameter(node)) && node.initializer !== undefined) {
    end = node.initializer.pos;
  } else if (
    ts.isClassLike(node) ||
    ts.isInterfaceDeclaration(node) ||
    ts.isEnumDeclaration(node)
  ) {
    end = node.members.pos - 1;
  } else if (ts.isModuleDeclaration(node) && node.body !== undefined) {
    end = node.body.getStart(file);
  } else if (ts.isFunctionLike(node) && 'body' in node && node.body !== undefined) {
    end = (node.body as TS.Node).getStart(file);
  }
  return file.text
    .slice(start, end)
    .replace(/[\s;{=]+$/, '')
    .replace(/^export\s+(?:default\s+)?/, '');
}

/**
 * @summary Writes a type with the checker.
 * @param {IContext} context The extraction state.
 * @param {TS.Type} type The type.
 * @param {TS.Node} [enclosing] The node whose scope names the type.
 * @returns {ITypeText} The type, marked as not written.
 */
function inferred(context: IContext, type: TS.Type, enclosing?: TS.Node): ITypeText {
  const { ts, checker } = context;
  const flags =
    ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope;
  return { text: checker.typeToString(type, enclosing, flags), written: false };
}

/**
 * @summary Returns the type of a declaration as written, else as the checker infers it.
 * @description A JSDoc type in a JavaScript file counts as written.
 * @param {IContext} context The extraction state.
 * @param {TS.Node} node The declaration.
 * @param {TS.TypeNode | undefined} typeNode The type annotation, when there is one.
 * @returns {ITypeText} The type.
 */
function typeOf(context: IContext, node: TS.Node, typeNode: TS.TypeNode | undefined): ITypeText {
  const { ts, checker } = context;
  const javascript = /\.[cm]?jsx?$/.test(node.getSourceFile().fileName);
  const written = typeNode ?? (javascript ? ts.getJSDocType(node) : undefined);
  if (written !== undefined) {
    return writtenType(context, written);
  }
  return inferred(context, checker.getTypeAtLocation(node), node);
}

/**
 * @summary Reads the type parameters of a declaration.
 * @param {IContext} context The extraction state.
 * @param {TS.Node} node The declaration.
 * @returns {ITypeParameter[]} The type parameters, also from a JSDoc `@template`.
 */
function typeParametersOf(context: IContext, node: TS.Node): ITypeParameter[] {
  const { ts } = context;
  const parameters = ts.getEffectiveTypeParameterDeclarations(
    node as TS.DeclarationWithTypeParameters,
  );
  return parameters.map((parameter) => ({
    name: parameter.name.text,
    ...(parameter.constraint === undefined ? {} : { constraint: parameter.constraint.getText() }),
    ...(parameter.default === undefined ? {} : { default: parameter.default.getText() }),
  }));
}

/**
 * @summary Reads the decorators of a node.
 * @param {IContext} context The extraction state.
 * @param {TS.Node} node The decorated node.
 * @returns {IDecoratorUsage[]} One entry for each decorator, in source order.
 */
function decoratorsOf(context: IContext, node: TS.Node): IDecoratorUsage[] {
  const { ts, checker } = context;
  const decorators = ts.canHaveDecorators(node) ? (ts.getDecorators(node) ?? []) : [];
  return decorators.map((decorator) => {
    const expression = decorator.expression;
    const callee = ts.isCallExpression(expression) ? expression.expression : expression;
    const args = ts.isCallExpression(expression) ? expression.arguments : [];
    let symbol = checker.getSymbolAtLocation(callee);
    if (symbol !== undefined && (symbol.flags & ts.SymbolFlags.Alias) !== 0) {
      symbol = checker.getAliasedSymbol(symbol);
    }
    const declaration = symbol?.declarations?.[0];
    const target =
      declaration !== undefined && inProject(context, declaration.getSourceFile())
        ? idOf(context, declaration)
        : undefined;
    return {
      name: callee.getText(),
      ...(target === undefined ? {} : { target }),
      arguments: args.map((argument) => {
        const value = evaluate(ts, checker, argument);
        return { text: argument.getText(), ...(value === undefined ? {} : { value }) };
      }),
    };
  });
}

/**
 * @summary Reads the modifiers of a declaration.
 * @param {IContext} context The extraction state.
 * @param {TS.Declaration} declaration The declaration.
 * @param {boolean} exported `true` when the module or the namespace exports the symbol.
 * @param {readonly TModifier[]} [extra=[]] More modifiers, such as `readonly` for a getter with no setter.
 * @returns {TModifier[]} The modifiers, in the order of the {@linkcode TModifier} type.
 */
function modifiersOf(
  context: IContext,
  declaration: TS.Declaration,
  exported: boolean,
  extra: readonly TModifier[] = [],
): TModifier[] {
  const { ts } = context;
  const flags = ts.getCombinedModifierFlags(declaration);
  const found = new Set<TModifier>(extra);
  const name = ts.getNameOfDeclaration(declaration);
  if (
    (flags & ts.ModifierFlags.Private) !== 0 ||
    (name !== undefined && ts.isPrivateIdentifier(name))
  ) {
    found.add('private');
  }
  if ((flags & ts.ModifierFlags.Protected) !== 0) {
    found.add('protected');
  }
  if ((flags & ts.ModifierFlags.Public) !== 0) {
    found.add('public');
  }
  if ((flags & ts.ModifierFlags.Static) !== 0) {
    found.add('static');
  }
  if ((flags & ts.ModifierFlags.Readonly) !== 0) {
    found.add('readonly');
  }
  if ((flags & ts.ModifierFlags.Abstract) !== 0) {
    found.add('abstract');
  }
  if ((flags & ts.ModifierFlags.Async) !== 0) {
    found.add('async');
  }
  if (exported) {
    found.add('exported');
  }
  return MODIFIER_ORDER.filter((modifier) => found.has(modifier));
}

/**
 * @summary Reads one signature of a function, a method, a constructor or a call signature.
 * @param {IContext} context The extraction state.
 * @param {TS.SignatureDeclaration} declaration The declaration.
 * @param {boolean} withDoc Keep the doc comment of this declaration (for overloads).
 * @returns {ISignature} The signature.
 */
function signatureOf(
  context: IContext,
  declaration: TS.SignatureDeclaration,
  withDoc: boolean,
): ISignature {
  const { ts, checker } = context;
  const parameters: IParameter[] = declaration.parameters.map((parameter) => ({
    name: parameter.name.getText(),
    type: typeOf(context, parameter, parameter.type),
    optional: checker.isOptionalParameter(parameter),
    rest: parameter.dotDotDotToken !== undefined,
    ...(parameter.initializer === undefined
      ? {}
      : { defaultValue: parameter.initializer.getText() }),
    decorators: decoratorsOf(context, parameter),
  }));
  let returnType: ITypeText | undefined;
  if (
    !ts.isConstructorDeclaration(declaration) &&
    !ts.isConstructSignatureDeclaration(declaration)
  ) {
    const javascript = /\.[cm]?jsx?$/.test(declaration.getSourceFile().fileName);
    const written =
      declaration.type ?? (javascript ? ts.getJSDocReturnType(declaration) : undefined);
    if (written !== undefined) {
      returnType = writtenType(context, written);
    } else {
      const signature = checker.getSignatureFromDeclaration(declaration);
      if (signature !== undefined) {
        returnType = inferred(context, checker.getReturnTypeOfSignature(signature), declaration);
      }
    }
  }
  const doc = withDoc ? docOf(context, declaration) : undefined;
  return {
    typeParameters: typeParametersOf(context, declaration),
    parameters,
    ...(returnType === undefined ? {} : { returnType }),
    ...(doc === undefined ? {} : { doc }),
    text: headerOf(context, declaration),
    source: locationOf(context, declaration),
  };
}

/**
 * @summary Reads the signatures of a group of declarations of one function or method.
 * @description
 * With overloads, the declarations with no body are the signatures, and the
 * implementation is not shown. Each overload keeps its own doc comment.
 * @param {IContext} context The extraction state.
 * @param {readonly TS.SignatureDeclaration[]} declarations The declarations.
 * @returns {ISignature[]} The signatures.
 */
function signaturesOf(
  context: IContext,
  declarations: readonly TS.SignatureDeclaration[],
): ISignature[] {
  const overloads = declarations.filter(
    (declaration) => !('body' in declaration) || declaration.body === undefined,
  );
  const shown = declarations.length > 1 && overloads.length > 0 ? overloads : declarations;
  return shown.map((declaration) => signatureOf(context, declaration, shown.length > 1));
}

/**
 * @summary The parts of a symbol that the caller of {@linkcode addSymbol} gives.
 */
interface ISymbolParts {
  /** The name. */
  readonly name: string;
  /** The kind. */
  readonly kind: TSymbolKind;
  /** The modifiers. */
  readonly modifiers: readonly TModifier[];
  /** The id of the parent symbol. */
  readonly parent: TSymbolId | undefined;
  /** The declaration whose text, place, doc and decorators the symbol gets. */
  readonly declaration: TS.Node;
  /** The other members of {@linkcode ITypeData}, such as `signatures` or `type`. */
  readonly extra: Partial<ITypeData>;
}

/**
 * @summary Adds a symbol to the extraction state.
 * @param {IContext} context The extraction state.
 * @param {TSymbolId} id The id of the symbol.
 * @param {ISymbolParts} parts The parts of the symbol.
 * @returns {TSymbolId} The id.
 */
function addSymbol(context: IContext, id: TSymbolId, parts: ISymbolParts): TSymbolId {
  const doc = parts.extra.doc ?? docOf(context, parts.declaration);
  const symbol: ITypeData = {
    id,
    name: parts.name,
    kind: parts.kind,
    modifiers: parts.modifiers,
    ...(parts.parent === undefined ? {} : { parent: parts.parent }),
    decorators: decoratorsOf(context, parts.declaration),
    text: headerOf(context, parts.declaration),
    source: locationOf(context, parts.declaration),
    ...parts.extra,
    ...(doc === undefined ? {} : { doc }),
    links: linksOf(context, parts.declaration.getSourceFile(), [
      doc,
      ...(parts.extra.signatures ?? []).map((signature) => signature.doc),
    ]),
  };
  context.symbols.set(id, symbol);
  return id;
}

/**
 * @summary Reads the members of a class, an interface or an object type literal.
 * @description
 * Members with the same name and the same `static` flag are one symbol: the overloads of a
 * method, or the `get` and `set` of an accessor. Parameter properties of the constructor
 * become fields. A field whose type is an object type, such as `commands: { … }`, has the
 * members of that type. Index signatures, static blocks and semicolons are skipped.
 * @param {IContext} context The extraction state.
 * @param {TSymbolId} parentId The id of the class, the interface or the type alias.
 * @param {readonly TS.Node[]} members The member nodes, in source order.
 * @returns {TSymbolId[]} The ids of the members, in source order.
 */
function readMembers(
  context: IContext,
  parentId: TSymbolId,
  members: readonly TS.Node[],
): TSymbolId[] {
  const { ts } = context;
  const groups = new Map<string, TS.Declaration[]>();
  for (const member of members) {
    if (
      ts.isIndexSignatureDeclaration(member) ||
      ts.isClassStaticBlockDeclaration(member) ||
      ts.isSemicolonClassElement(member) ||
      ts.isCallSignatureDeclaration(member) ||
      ts.isConstructSignatureDeclaration(member)
    ) {
      continue;
    }
    const declaration = member as TS.Declaration;
    const key = `${isStatic(context, declaration) ? '.' : '#'}${nameOf(context, declaration)}`;
    groups.set(key, [...(groups.get(key) ?? []), declaration]);
    if (ts.isConstructorDeclaration(member)) {
      for (const parameter of member.parameters) {
        if (
          (ts.getCombinedModifierFlags(parameter) & ts.ModifierFlags.ParameterPropertyModifier) !==
          0
        ) {
          groups.set(`#${parameter.name.getText()}`, [parameter]);
        }
      }
    }
  }
  const ids: TSymbolId[] = [];
  for (const declarations of groups.values()) {
    const first = declarations[0] as TS.Declaration;
    const id = idOf(context, first);
    const name = nameOf(context, first);
    if (ts.isConstructorDeclaration(first)) {
      const doc = overloadedDocOf(context, declarations);
      ids.push(
        addSymbol(context, id, {
          name,
          kind: 'constructor',
          modifiers: modifiersOf(context, first, false),
          parent: parentId,
          declaration: first,
          extra: {
            signatures: signaturesOf(context, declarations as TS.ConstructorDeclaration[]),
            ...(doc === undefined ? {} : { doc }),
          },
        }),
      );
    } else if (ts.isMethodDeclaration(first) || ts.isMethodSignature(first)) {
      const generator = ts.isMethodDeclaration(first) && first.asteriskToken !== undefined;
      const doc = overloadedDocOf(context, declarations);
      ids.push(
        addSymbol(context, id, {
          name,
          kind: generator ? 'generator' : 'method',
          modifiers: modifiersOf(context, first, false),
          parent: parentId,
          declaration: first,
          extra: {
            signatures: signaturesOf(context, declarations as TS.SignatureDeclaration[]),
            ...(doc === undefined ? {} : { doc }),
          },
        }),
      );
    } else if (ts.isGetAccessorDeclaration(first) || ts.isSetAccessorDeclaration(first)) {
      const getter = declarations.find((declaration) =>
        ts.isGetAccessorDeclaration(declaration),
      ) as TS.GetAccessorDeclaration | undefined;
      const setter = declarations.find((declaration) =>
        ts.isSetAccessorDeclaration(declaration),
      ) as TS.SetAccessorDeclaration | undefined;
      const type =
        getter !== undefined
          ? (signatureOf(context, getter, false).returnType ??
            inferred(context, context.checker.getTypeAtLocation(getter)))
          : typeOf(context, setter as TS.SetAccessorDeclaration, setter?.parameters[0]?.type);
      ids.push(
        addSymbol(context, id, {
          name,
          kind: 'accessor',
          modifiers: modifiersOf(context, first, false, setter === undefined ? ['readonly'] : []),
          parent: parentId,
          declaration: getter ?? first,
          extra: { type },
        }),
      );
    } else {
      // Fields: property declarations, property signatures and parameter properties.
      const node = first as TS.PropertyDeclaration | TS.PropertySignature | TS.ParameterDeclaration;
      const initializer = 'initializer' in node ? node.initializer : undefined;
      const value =
        initializer !== undefined && isSimpleValue(context, initializer)
          ? initializer.getText()
          : undefined;
      const inner = literalMembers(context, node.type);
      const paramDoc =
        ts.isParameter(node) && docOf(context, node) === undefined
          ? parameterDocOf(context, node)
          : undefined;
      ids.push(
        addSymbol(context, id, {
          name,
          kind: 'field',
          modifiers: modifiersOf(context, first, false),
          parent: parentId,
          declaration: first,
          extra: {
            type: typeOf(context, node, node.type),
            ...(value === undefined ? {} : { value }),
            ...(paramDoc === undefined ? {} : { doc: paramDoc }),
            ...(inner.length === 0 ? {} : { members: readMembers(context, id, inner) }),
          },
        }),
      );
    }
  }
  return ids;
}

/**
 * @summary Returns the doc of a parameter property that has no comment of its own: the text of the `@param` tag of its constructor.
 * @description
 * `constructor(readonly capacity: number)` declares a field. Its doc is the `@param
 * capacity` tag of the constructor comment, as a comment with that text as its body.
 * @param {IContext} context The extraction state.
 * @param {TS.ParameterDeclaration} parameter The parameter property.
 * @returns {IDocComment | undefined} The doc, or `undefined` when the constructor does not document it.
 */
function parameterDocOf(
  context: IContext,
  parameter: TS.ParameterDeclaration,
): IDocComment | undefined {
  const name = parameter.name.getText();
  const block = docOf(context, parameter.parent)?.blocks.find(
    (tag) => tag.canonicalName === 'param' && tag.parameter?.name === name,
  );
  return block === undefined || block.content.length === 0
    ? undefined
    : { kind: 'docComment', body: block.content, blocks: [], range: block.range };
}

/**
 * @summary Tells if an expression is a simple value to show: a literal or a negative number.
 * @param {IContext} context The extraction state.
 * @param {TS.Expression} expression The expression.
 * @returns {boolean} `true` for a string, number, boolean, `null` or plain template literal.
 */
function isSimpleValue(context: IContext, expression: TS.Expression): boolean {
  const { ts } = context;
  return (
    ts.isStringLiteral(expression) ||
    ts.isNumericLiteral(expression) ||
    ts.isNoSubstitutionTemplateLiteral(expression) ||
    expression.kind === ts.SyntaxKind.TrueKeyword ||
    expression.kind === ts.SyntaxKind.FalseKeyword ||
    expression.kind === ts.SyntaxKind.NullKeyword ||
    (ts.isPrefixUnaryExpression(expression) && ts.isNumericLiteral(expression.operand))
  );
}

/**
 * @summary Reads one symbol and its members, once.
 * @description
 * The symbol can have several declarations: the overloads of a function, or merged
 * declarations such as a function and a namespace of the same name. The kind comes from
 * the strongest declaration (class, enum, interface, function, namespace, then variable).
 * @param {IContext} context The extraction state.
 * @param {TS.Symbol} symbol The symbol, with aliases already resolved.
 * @param {boolean} exported `true` when the module or the namespace exports the symbol.
 * @param {TSymbolId} [parent] The id of the namespace that holds the symbol.
 * @returns {TSymbolId | undefined} The id, or `undefined` for a symbol with no declaration in the project.
 */
function readSymbol(
  context: IContext,
  symbol: TS.Symbol,
  exported: boolean,
  parent?: TSymbolId,
): TSymbolId | undefined {
  const { ts, checker } = context;
  const declarations = (symbol.declarations ?? []).filter((declaration) =>
    inProject(context, declaration.getSourceFile()),
  );
  const first = declarations[0];
  if (first === undefined || ts.isSourceFile(first)) {
    return undefined;
  }
  const id = idOf(context, first);
  if (context.started.has(id)) {
    return id;
  }
  context.started.add(id);
  const name = ts.isExportAssignment(first) ? 'default' : nameOf(context, first);
  const find = <T extends TS.Node>(test: (node: TS.Node) => node is T): T | undefined =>
    declarations.find(test) as T | undefined;
  const base = (
    declaration: TS.Declaration,
    kind: TSymbolKind,
    extra: Partial<ITypeData>,
  ): TSymbolId =>
    addSymbol(context, id, {
      name,
      kind,
      modifiers: modifiersOf(context, declaration, exported),
      parent,
      declaration,
      extra,
    });

  // Namespace members, also for a function or class merged with a namespace.
  const namespaceMembers = (): TSymbolId[] => {
    const namespaces = declarations.filter((declaration) => ts.isModuleDeclaration(declaration));
    if (namespaces.length === 0) {
      return [];
    }
    return checker
      .getExportsOfModule(symbol)
      .map((member) => readSymbol(context, resolveAlias(context, member), true, id))
      .filter((memberId): memberId is TSymbolId => memberId !== undefined);
  };

  const classNode = find(ts.isClassLike);
  if (classNode !== undefined) {
    const members = readMembers(context, id, classNode.members);
    return base(classNode, 'class', {
      typeParameters: typeParametersOf(context, classNode),
      ...heritageOf(context, classNode),
      members: [...members, ...namespaceMembers()],
    });
  }
  const enumNode = find(ts.isEnumDeclaration);
  if (enumNode !== undefined) {
    const members = enumNode.members.map((member) => {
      const memberId = idOf(context, member);
      const constant = checker.getConstantValue(member);
      const value =
        member.initializer?.getText() ??
        (constant === undefined ? undefined : JSON.stringify(constant));
      return addSymbol(context, memberId, {
        name: nameOf(context, member),
        kind: 'enum-member',
        modifiers: [],
        parent: id,
        declaration: member,
        extra: value === undefined ? {} : { value },
      });
    });
    return base(enumNode, 'enum', { members });
  }
  const interfaceNode = find(ts.isInterfaceDeclaration);
  if (interfaceNode !== undefined) {
    const allMembers = declarations
      .filter(ts.isInterfaceDeclaration)
      .flatMap((node) => [...node.members]);
    const callSignatures = allMembers.filter(
      (member): member is TS.CallSignatureDeclaration | TS.ConstructSignatureDeclaration =>
        ts.isCallSignatureDeclaration(member) || ts.isConstructSignatureDeclaration(member),
    );
    return base(interfaceNode, 'interface', {
      typeParameters: typeParametersOf(context, interfaceNode),
      ...heritageOf(context, interfaceNode),
      members: readMembers(context, id, allMembers),
      ...(callSignatures.length === 0
        ? {}
        : { signatures: callSignatures.map((signature) => signatureOf(context, signature, true)) }),
    });
  }
  const aliasNode = find(ts.isTypeAliasDeclaration);
  if (aliasNode !== undefined) {
    let typeNode = aliasNode.type;
    while (ts.isParenthesizedTypeNode(typeNode)) {
      typeNode = typeNode.type;
    }
    const kind: TSymbolKind = ts.isUnionTypeNode(typeNode)
      ? 'union'
      : ts.isTypeLiteralNode(typeNode) || ts.isMappedTypeNode(typeNode)
        ? 'object'
        : 'type-alias';
    return base(aliasNode, kind, {
      typeParameters: typeParametersOf(context, aliasNode),
      type: writtenType(context, aliasNode.type),
      ...(ts.isTypeLiteralNode(typeNode)
        ? { members: readMembers(context, id, typeNode.members) }
        : {}),
    });
  }
  const functions = declarations.filter((declaration): declaration is TS.FunctionDeclaration =>
    ts.isFunctionDeclaration(declaration),
  );
  const functionNode = functions[0];
  if (functionNode !== undefined) {
    const doc = overloadedDocOf(context, functions);
    const decorator = doc?.blocks.some((block) => block.canonicalName === 'decorator') === true;
    const kind: TSymbolKind =
      functionNode.asteriskToken !== undefined ? 'generator' : decorator ? 'decorator' : 'function';
    const members = namespaceMembers();
    return base(functionNode, kind, {
      signatures: signaturesOf(context, functions),
      ...(doc === undefined ? {} : { doc }),
      ...(members.length === 0 ? {} : { members }),
    });
  }
  const namespaceNode = find(ts.isModuleDeclaration);
  if (namespaceNode !== undefined) {
    return base(namespaceNode, 'namespace', { members: namespaceMembers() });
  }
  const variableNode = find(ts.isVariableDeclaration);
  if (variableNode !== undefined) {
    return readVariable(context, variableNode, base);
  }
  const typedef = find(
    (node): node is TS.JSDocTypedefTag | TS.JSDocCallbackTag =>
      ts.isJSDocTypedefTag(node) || ts.isJSDocCallbackTag(node),
  );
  if (typedef !== undefined) {
    return readTypedef(context, id, name, typedef, exported, parent);
  }
  const assignment = find(ts.isExportAssignment);
  if (assignment !== undefined) {
    const kind: TSymbolKind = ts.isObjectLiteralExpression(assignment.expression)
      ? 'object'
      : ts.isArrayLiteralExpression(assignment.expression)
        ? 'array'
        : 'variable';
    return base(assignment, kind, {
      type: inferred(context, checker.getTypeAtLocation(assignment.expression)),
    });
  }
  return undefined;
}

/**
 * @summary Reads a JSDoc `@typedef` or `@callback` of a JavaScript file.
 * @description
 * A `@typedef` with `@property` tags is an `object` whose properties are fields. Other
 * typedefs and callbacks are type aliases. The doc comment of the symbol is the comment
 * that holds the tag.
 * @param {IContext} context The extraction state.
 * @param {TSymbolId} id The id of the symbol.
 * @param {string} name The name of the symbol.
 * @param {TS.JSDocTypedefTag | TS.JSDocCallbackTag} tag The tag.
 * @param {boolean} exported `true` when the module exports the type.
 * @param {TSymbolId | undefined} parent The id of the namespace that holds the symbol.
 * @returns {TSymbolId} The id.
 */
function readTypedef(
  context: IContext,
  id: TSymbolId,
  name: string,
  tag: TS.JSDocTypedefTag | TS.JSDocCallbackTag,
  exported: boolean,
  parent: TSymbolId | undefined,
): TSymbolId {
  const { ts, checker } = context;
  const expression = tag.typeExpression;
  const properties =
    expression !== undefined && ts.isJSDocTypeLiteral(expression)
      ? (expression.jsDocPropertyTags ?? [])
      : [];
  const members = properties.map((property) => {
    const propertyName = property.name.getText();
    return addSymbol(context, `${id}#${propertyName}`, {
      name: propertyName,
      kind: 'field',
      modifiers: [],
      parent: id,
      declaration: property,
      extra: {
        type:
          property.typeExpression === undefined
            ? inferred(context, checker.getTypeAtLocation(property))
            : writtenType(context, property.typeExpression.type),
      },
    });
  });
  const comment = tag.parent;
  const doc = ts.isJSDoc(comment)
    ? parseComment(context, tag.getSourceFile(), comment.pos, comment.end, comment)
    : undefined;
  const type: ITypeText =
    expression !== undefined &&
    !ts.isJSDocTypeLiteral(expression) &&
    ts.isJSDocTypeExpression(expression)
      ? writtenType(context, expression.type)
      : inferred(context, checker.getTypeAtLocation(tag), tag);
  return addSymbol(context, id, {
    name,
    kind: properties.length > 0 ? 'object' : 'type-alias',
    modifiers: exported ? ['exported'] : [],
    parent,
    declaration: tag,
    extra: {
      type,
      ...(members.length === 0 ? {} : { members }),
      ...(doc === undefined ? {} : { doc }),
    },
  });
}

/**
 * @summary Reads a variable: a function when its value is a function, else a variable, an array or an object.
 * @param {IContext} context The extraction state.
 * @param {TS.VariableDeclaration} node The declaration.
 * @param {Function} base Adds the symbol with its kind and extra members.
 * @returns {TSymbolId} The id.
 */
function readVariable(
  context: IContext,
  node: TS.VariableDeclaration,
  base: (declaration: TS.Declaration, kind: TSymbolKind, extra: Partial<ITypeData>) => TSymbolId,
): TSymbolId {
  const { ts, checker } = context;
  let initializer = node.initializer;
  while (
    initializer !== undefined &&
    (ts.isParenthesizedExpression(initializer) ||
      ts.isAsExpression(initializer) ||
      ts.isSatisfiesExpression(initializer))
  ) {
    initializer = initializer.expression;
  }
  if (
    initializer !== undefined &&
    (ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer))
  ) {
    const generator =
      ts.isFunctionExpression(initializer) && initializer.asteriskToken !== undefined;
    return base(node, generator ? 'generator' : 'function', {
      signatures: [signatureOf(context, initializer, false)],
    });
  }
  const type = typeOf(context, node, node.type);
  const checkerType = checker.getTypeAtLocation(node);
  const typeNode = node.type;
  const kind: TSymbolKind =
    (initializer !== undefined && ts.isArrayLiteralExpression(initializer)) ||
    (typeNode !== undefined && (ts.isArrayTypeNode(typeNode) || ts.isTupleTypeNode(typeNode))) ||
    checker.isArrayType(checkerType) ||
    checker.isTupleType(checkerType)
      ? 'array'
      : (initializer !== undefined && ts.isObjectLiteralExpression(initializer)) ||
          (typeNode !== undefined && ts.isTypeLiteralNode(typeNode))
        ? 'object'
        : 'variable';
  const constant = (ts.getCombinedNodeFlags(node) & ts.NodeFlags.Const) !== 0;
  const value =
    constant && initializer !== undefined && isSimpleValue(context, initializer)
      ? initializer.getText()
      : undefined;
  return base(node, kind, { type, ...(value === undefined ? {} : { value }) });
}

/**
 * @summary Reads the `extends` and `implements` clauses of a class or an interface.
 * @param {IContext} context The extraction state.
 * @param {TS.ClassLikeDeclaration | TS.InterfaceDeclaration} node The declaration.
 * @returns {Pick<ITypeData, 'heritage'>} An object with the clauses, or an empty object when there are none.
 */
function heritageOf(
  context: IContext,
  node: TS.ClassLikeDeclaration | TS.InterfaceDeclaration,
): Pick<ITypeData, 'heritage'> {
  const { ts } = context;
  const clauses = node.heritageClauses ?? [];
  const texts = (token: TS.SyntaxKind): ITypeText[] =>
    clauses
      .filter((clause) => clause.token === token)
      .flatMap((clause) => clause.types.map((type) => writtenType(context, type)));
  const extendsTypes = texts(ts.SyntaxKind.ExtendsKeyword);
  const implementsTypes = texts(ts.SyntaxKind.ImplementsKeyword);
  const heritage: IHeritage = { extends: extendsTypes, implements: implementsTypes };
  return extendsTypes.length === 0 && implementsTypes.length === 0 ? {} : { heritage };
}

/**
 * @summary Follows an import or export alias to the symbol it names.
 * @param {IContext} context The extraction state.
 * @param {TS.Symbol} symbol The symbol.
 * @returns {TS.Symbol} The aliased symbol, or `symbol` when it is not an alias.
 */
function resolveAlias(context: IContext, symbol: TS.Symbol): TS.Symbol {
  return (symbol.flags & context.ts.SymbolFlags.Alias) !== 0
    ? context.checker.getAliasedSymbol(symbol)
    : symbol;
}

/**
 * @summary Describes where a declaration outside the project comes from.
 * @param {IContext} context The extraction state.
 * @param {TS.Declaration | undefined} declaration The declaration.
 * @returns {string} The package path after `node_modules/`, or the path relative to the project.
 */
function externalOf(context: IContext, declaration: TS.Declaration | undefined): string {
  if (declaration === undefined) {
    return 'unknown';
  }
  const name = declaration.getSourceFile().fileName.replace(/\\/g, '/');
  const index = name.lastIndexOf('/node_modules/');
  if (index >= 0) {
    return name.slice(index + '/node_modules/'.length);
  }
  const from = context.root.split('/').filter(Boolean);
  const to = name.split('/').filter(Boolean);
  let shared = 0;
  while (shared < from.length && shared < to.length && from[shared] === to[shared]) {
    shared += 1;
  }
  return [...from.slice(shared).map(() => '..'), ...to.slice(shared)].join('/');
}

/**
 * @summary Reads one source file: its overview, exports and re-export statements.
 * @param {IContext} context The extraction state.
 * @param {TS.SourceFile} file The source file.
 * @param {boolean} includeNonExported Also read top-level declarations that the module does not export.
 * @returns {IModuleExtraction} The module.
 */
function readModule(
  context: IContext,
  file: TS.SourceFile,
  includeNonExported: boolean,
): IModuleExtraction {
  const { ts, checker } = context;
  const exports: IExportEntry[] = [];
  const moduleSymbol = checker.getSymbolAtLocation(file);
  const exportedSymbols = new Set<TS.Symbol>();
  for (const exportSymbol of moduleSymbol === undefined
    ? []
    : checker.getExportsOfModule(moduleSymbol)) {
    const resolved = resolveAlias(context, exportSymbol);
    exportedSymbols.add(resolved);
    const declaration = resolved.declarations?.[0];
    if (declaration !== undefined && ts.isSourceFile(declaration)) {
      // `export * as name from` exports a whole module, not a symbol.
      exports.push({
        name: exportSymbol.name,
        ...(inProject(context, declaration)
          ? { module: relative(context, declaration.fileName) }
          : { external: externalOf(context, declaration) }),
        local: false,
      });
      continue;
    }
    const local =
      (exportSymbol.flags & ts.SymbolFlags.Alias) === 0 && declaration?.getSourceFile() === file;
    const target = readSymbol(context, resolved, true);
    exports.push({
      name: exportSymbol.name,
      ...(target === undefined ? { external: externalOf(context, declaration) } : { target }),
      local,
    });
  }
  if (includeNonExported) {
    for (const statement of file.statements) {
      const declarations = ts.isVariableStatement(statement)
        ? [...statement.declarationList.declarations]
        : [statement];
      for (const declaration of declarations) {
        const name = ts.getNameOfDeclaration(declaration as TS.Declaration);
        const symbol = name === undefined ? undefined : checker.getSymbolAtLocation(name);
        if (symbol !== undefined && !exportedSymbols.has(symbol)) {
          readSymbol(context, symbol, false);
        }
      }
    }
  }
  const overview = overviewOf(context, file);
  return {
    file: relative(context, file.fileName),
    kind: /\.[cm]?jsx?$/.test(file.fileName) ? 'module-js' : 'module-ts',
    ...overview,
    exports,
    reexports: reexportsOf(context, file),
    links: linksOf(context, file, [overview.doc]),
  };
}

/**
 * @summary Finds the file overview: the first doc comment with an overview tag.
 * @param {IContext} context The extraction state.
 * @param {TS.SourceFile} file The source file.
 * @returns {Pick<IModuleExtraction, 'doc'>} An object with the parsed overview, or an empty object.
 */
function overviewOf(context: IContext, file: TS.SourceFile): Pick<IModuleExtraction, 'doc'> {
  const start = overviewStart(context, file);
  if (start === undefined) {
    return {};
  }
  const end = file.text.indexOf('*/', start) + 2;
  return { doc: withOverviewText(parseComment(context, file, start, end), file) };
}

/**
 * @summary Finds where the comment that describes a file starts: the first doc comment with an overview tag.
 * @param {IContext} context The extraction state.
 * @param {TS.SourceFile} file The source file.
 * @returns {number | undefined} The offset of `/**`, or `undefined` when the file has no overview.
 */
function overviewStart(context: IContext, file: TS.SourceFile): number | undefined {
  const { ts, overviews, registry } = context;
  if (!overviews.has(file.fileName)) {
    const starts = [0, ...file.statements.map((statement) => statement.getFullStart())];
    const comments = starts.flatMap((start) => ts.getLeadingCommentRanges(file.text, start) ?? []);
    const overview = comments.find(({ pos, end }) => {
      const text = file.text.slice(pos, end);
      // A comment can also have the name of such a tag in its text, or in an example.
      return (
        text.startsWith('/**') &&
        OVERVIEW_TAG.test(text) &&
        parseDocComment(text, registry === undefined ? {} : { registry }).comment.blocks.some(
          (block) => OVERVIEW_TAG.test(`@${block.canonicalName}`),
        )
      );
    });
    overviews.set(file.fileName, overview?.pos);
  }
  return overviews.get(file.fileName);
}

/**
 * @summary Moves the text after an overview tag to the body of the comment, when the comment has no other summary.
 * @description
 * JSDoc writes the overview after `@fileoverview`. After `@module`, the text of the same line is
 * the name of the module, and the lines under it are the overview:
 *
 * ```text
 *   @fileoverview Text helpers.      @module lib/text
 *                                    Text helpers.
 * ```
 * @param {IDocComment} doc The comment.
 * @param {TS.SourceFile} file The file of the comment.
 * @returns {IDocComment} The comment, or a new one with the text in its body.
 */
function withOverviewText(doc: IDocComment, file: TS.SourceFile): IDocComment {
  const hasText = (nodes: readonly TInlineNode[]): boolean =>
    nodes.some((node) => node.kind !== 'text' || node.text.trim() !== '');
  if (
    hasText(doc.body) ||
    doc.blocks.some((each) => each.canonicalName === 'summary' && hasText(each.content))
  ) {
    return doc;
  }
  for (const block of doc.blocks) {
    const [first] = block.content;
    if (first === undefined || !OVERVIEW_TAG.test(`@${block.canonicalName}`)) {
      continue;
    }
    let body = block.content;
    if (
      block.canonicalName === 'module' &&
      !file.text.slice(block.nameRange.end, first.range.start).includes('\n')
    ) {
      // The first line is the name of the module.
      const at = body.findIndex((node) => node.kind === 'text' && node.text.includes('\n'));
      const line = body[at];
      body =
        line?.kind === 'text'
          ? [
              { ...line, text: line.text.slice(line.text.indexOf('\n') + 1).trimStart() },
              ...body.slice(at + 1),
            ]
          : [];
    }
    if (hasText(body)) {
      const blocks = doc.blocks.map((each) => (each === block ? { ...each, content: [] } : each));
      return { ...doc, body, blocks };
    }
  }
  return doc;
}

/**
 * @summary Reads the re-export statements of a file, such as `export * from './a.ts'`.
 * @param {IContext} context The extraction state.
 * @param {TS.SourceFile} file The source file.
 * @returns {IReexport[]} The statements, in source order.
 */
function reexportsOf(context: IContext, file: TS.SourceFile): IReexport[] {
  const { ts, checker } = context;
  const result: IReexport[] = [];
  for (const statement of file.statements) {
    if (!ts.isExportDeclaration(statement) || statement.moduleSpecifier === undefined) {
      continue;
    }
    const specifier = (statement.moduleSpecifier as TS.StringLiteral).text;
    const target = checker.getSymbolAtLocation(statement.moduleSpecifier)?.valueDeclaration;
    const targetFile =
      target !== undefined && ts.isSourceFile(target) && inProject(context, target)
        ? relative(context, target.fileName)
        : undefined;
    const clause = statement.exportClause;
    result.push({
      specifier,
      ...(targetFile === undefined ? {} : { file: targetFile }),
      names:
        clause !== undefined && ts.isNamedExports(clause)
          ? clause.elements.map((element) => ({
              exported: element.name.text,
              original: (element.propertyName ?? element.name).getText(),
            }))
          : [],
      ...(clause !== undefined && ts.isNamespaceExport(clause)
        ? { namespace: clause.name.getText() }
        : {}),
      typeOnly: statement.isTypeOnly,
    });
  }
  return result;
}

/**
 * @summary Reads the modules and symbols of a program with its type checker.
 *
 * @description
 * The function reads each source file of the program that is in `options.projectDir` and
 * is not a declaration file or a file in `node_modules`. For each file it reads the file
 * overview, the exports and the re-export statements. For each exported symbol that the
 * project declares, it reads the symbol and its members once. With
 * `options.includeNonExported`, it also reads the top-level declarations that no module
 * exports, which an application needs.
 *
 * Call it only for a program with no compile errors. The program package does the type
 * check first (step 3 of the pipeline).
 *
 * @example
 * Example 1: A library
 * ```ts
 * const contents = extractProgram(ts, program, { projectDir });
 * contents.modules.find((module) => module.file === 'src/index.ts')?.exports;
 * ```
 *
 * @example
 * Example 2: An application, with the tags of the project
 * ```ts
 * extractProgram(ts, program, { projectDir, includeNonExported: true, registry });
 * ```
 *
 * @param {typeof TS} ts The TypeScript module of the project.
 * @param {TS.Program} program A program with no compile errors.
 * @param {IExtractOptions} options The project folder and the options.
 * @returns {TProgramContents} The modules, the symbols and the doc comment problems.
 *
 * @public
 */
export function extractProgram(
  ts: typeof TS,
  program: TS.Program,
  options: IExtractOptions,
): TProgramContents {
  const root = `${options.projectDir.replace(/\\/g, '/').replace(/\/$/, '')}/`;
  const context: IContext = {
    ts,
    checker: program.getTypeChecker(),
    program,
    root,
    registry: options.registry,
    symbols: new Map(),
    started: new Set(),
    docProblems: [],
    checkerLinks: new Map(),
    comments: new Map(),
    overviews: new Map(),
  };
  const modules = program
    .getSourceFiles()
    .filter((file) => inProject(context, file))
    .map((file) => readModule(context, file, options.includeNonExported === true));
  return {
    modules,
    symbols: Object.fromEntries(context.symbols),
    docProblems: context.docProblems,
  };
}
