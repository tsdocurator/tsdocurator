/**
 * @fileoverview
 * @summary Reads the doc comments of a declaration and of a file.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type TS from 'typescript';

import { NODE_KIND, TAG, TAG_SYNTAX } from '../../doctree/doctree.const.ts';
import type {
  IBlockTagNode,
  IDocComment,
  IDocDiagnostic,
  TInlineNode,
} from '../../doctree/doctree.types.ts';
import { parseDocComment } from '../../doctree/parser/index.ts';
import { SEVERITY } from '../../model/model.const.ts';
import type { ILinkResolution, IModuleExtraction } from '../../model/model.types.ts';
import type { IContext } from '../extractor.types.ts';
import { relative, targetOf } from '../identity/identity.ts';
import { NAMED_TYPE_TAGS, OVERVIEW_TAG, REFERENCE_TAGS, TYPE_TAGS } from './comments.const.ts';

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
export function docOf(context: IContext, node: TS.Node): IDocComment | undefined {
  const { ts } = context;
  const comments = ts.getJSDocCommentsAndTags(node).filter((entry) => ts.isJSDoc(entry));
  const comment = comments[comments.length - 1];
  const file = node.getSourceFile();
  if (comment === undefined || comment.pos === overviewStart(context, file)) {
    return undefined;
  }
  const doc = parseComment(context, file, comment.pos, comment.end, comment);
  const placed = withTypeText(
    withoutOverviewTag(context, doc, file),
    ts.getNameOfDeclaration(node as TS.Declaration)?.getText(),
  );
  if (placed !== doc) {
    context.comments.set(`${file.fileName}#${comment.pos}`, placed);
  }
  return placed;
}

/**
 * @summary Moves the text of an overview tag to the description, for a comment that describes a symbol, and reports the tag.
 * @description
 * A comment such as `@fileoverview A backend for files.` above a class is a mistake, because the
 * file has another comment for that. The pages have no place for the tag, so the symbol gets the
 * text.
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
    severity: SEVERITY.WARNING,
    message: `The tag "@${tag.name}" describes a file, and this comment describes a symbol. The docs show the text as the description of the symbol. Remove the tag.`,
    range: tag.nameRange,
  });
  const separator: readonly TInlineNode[] =
    doc.body.length === 0 || tag.content.length === 0
      ? []
      : [{ kind: NODE_KIND.TEXT, text: '\n\n', range: tag.nameRange }];
  return {
    ...doc,
    body: [...doc.body, ...separator, ...tag.content],
    blocks: doc.blocks.filter((block) => block !== tag),
  };
}

/**
 * @summary Moves the text after the type of `@type`, `@constant`, `@enum` and `@member` to the description.
 * @description
 * JavaScript code often has the short form `@type {number} The size of a page.`, and the pages have
 * no place for the text of these tags. The text is the summary when the comment has no other text.
 * JSDoc also permits the name of the symbol after its type. The name is not a part of the text.
 * @param {IDocComment} doc The comment of a symbol.
 * @param {string | undefined} name The name of the symbol, or `undefined` when it has none.
 * @returns {IDocComment} The same comment when it has no such text, or a new one.
 */
function withTypeText(doc: IDocComment, name: string | undefined): IDocComment {
  const moved: IBlockTagNode[] = [];
  const blocks = doc.blocks.map((block): IBlockTagNode => {
    if (!TYPE_TAGS.includes(block.canonicalName) || block.content.length === 0) {
      return block;
    }
    const content = NAMED_TYPE_TAGS.includes(block.canonicalName)
      ? withoutName(block.content, name)
      : block.content;
    if (content.length > 0) {
      moved.push({ ...block, name: TAG.DESCRIPTION, canonicalName: TAG.DESCRIPTION, content });
    }
    return { ...block, content: [] };
  });
  if (blocks.every((block, index) => block === doc.blocks[index])) {
    return doc;
  }
  const hasSummary =
    doc.body.length > 0 || doc.blocks.some((block) => block.canonicalName === TAG.SUMMARY);
  const [first, ...rest] = moved;
  return first === undefined || hasSummary
    ? { ...doc, blocks: [...blocks, ...moved] }
    : { ...doc, body: first.content, blocks: [...blocks, ...rest] };
}

/**
 * @summary Removes the name of a symbol from the start of the text of `@constant` or `@member`.
 * @description
 * `LIMIT The most jobs.` and `LIMIT - The most jobs.` start with the name as a label, so the name
 * goes. In `LIMIT is the most jobs.` it is a word of the sentence, so it stays.
 * @param {readonly TInlineNode[]} content The text of the tag.
 * @param {string | undefined} name The name of the symbol.
 * @returns {readonly TInlineNode[]} The text without the label.
 */
function withoutName(
  content: readonly TInlineNode[],
  name: string | undefined,
): readonly TInlineNode[] {
  const [first, ...rest] = content;
  if (
    first?.kind !== NODE_KIND.TEXT ||
    name === undefined ||
    !first.text.trimStart().startsWith(name)
  ) {
    return content;
  }
  const after = first.text.trimStart().slice(name.length);
  const label = /^\s*$|^\s+-\s*|^\s+(?=\p{Lu})/u.exec(after)?.[0];
  if (label === undefined) {
    return content;
  }
  const text = after.slice(label.length);
  return text === '' ? rest : [{ ...first, text }, ...rest];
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
export function overloadedDocOf(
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
  if (!hidden.blocks.some((block) => block.canonicalName === TAG.INTERNAL)) {
    addProblem(context, implementation.getSourceFile(), {
      code: 'hidden-comment',
      severity: SEVERITY.WARNING,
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
 * With the TypeScript node of the comment, the checker resolves each name of `{@link}`,
 * `{@linkcode}`, `{@linkplain}` and `@see`. The function keeps the results by source offset, for
 * {@linkcode linksOf}.
 * @param {IContext} context The extraction state.
 * @param {TS.SourceFile} file The file.
 * @param {number} start The offset of `/**`.
 * @param {number} end The offset after the closing delimiter.
 * @param {TS.JSDoc} [node] The TypeScript node of the comment.
 * @returns {IDocComment} The parsed comment.
 */
export function parseComment(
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
 * A reference is an inline tag with content and the `reference` syntax, such as `{@link Foo}`. It
 * is also a block tag with a parsed reference, such as `@see Foo`.
 * @param {IContext} context The extraction state.
 * @param {TS.SourceFile} file The file of the comments.
 * @param {ReadonlyArray<IDocComment | undefined>} docs The parsed comments.
 * @returns {ILinkResolution[]} The references, in source order.
 */
export function linksOf(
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
        node.kind === NODE_KIND.INLINE_TAG &&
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
    ? definition.syntax === TAG_SYNTAX.REFERENCE
    : REFERENCE_TAGS.includes(name);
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
export function parameterDocOf(
  context: IContext,
  parameter: TS.ParameterDeclaration,
): IDocComment | undefined {
  return namedTagDoc(docOf(context, parameter.parent), TAG.PARAM, parameter.name.getText());
}

/**
 * @summary Returns the text of a `@param` or `@property` tag as a comment, for the field that the tag describes.
 * @param {IDocComment | undefined} doc The comment with the tag.
 * @param {string} tag The main name of the tag.
 * @param {string} name The name after the tag, such as `amount` or `options.name`.
 * @returns {IDocComment | undefined} The doc, or `undefined` when there is no such tag, or no text.
 */
export function namedTagDoc(
  doc: IDocComment | undefined,
  tag: string,
  name: string,
): IDocComment | undefined {
  const block = doc?.blocks.find(
    (each) => each.canonicalName === tag && each.parameter?.name === name,
  );
  return block === undefined || block.content.length === 0
    ? undefined
    : { kind: NODE_KIND.DOC_COMMENT, body: block.content, blocks: [], range: block.range };
}

/**
 * @summary Finds the file overview: the first doc comment with an overview tag.
 * @param {IContext} context The extraction state.
 * @param {TS.SourceFile} file The source file.
 * @returns {Pick<IModuleExtraction, 'doc'>} An object with the parsed overview, or an empty object.
 */
export function overviewOf(context: IContext, file: TS.SourceFile): Pick<IModuleExtraction, 'doc'> {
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
    nodes.some((node) => node.kind !== NODE_KIND.TEXT || node.text.trim() !== '');
  if (
    hasText(doc.body) ||
    doc.blocks.some((each) => each.canonicalName === TAG.SUMMARY && hasText(each.content))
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
      block.canonicalName === TAG.MODULE &&
      !file.text.slice(block.nameRange.end, first.range.start).includes('\n')
    ) {
      // The first line is the name of the module.
      const at = body.findIndex((node) => node.kind === NODE_KIND.TEXT && node.text.includes('\n'));
      const line = body[at];
      body =
        line?.kind === NODE_KIND.TEXT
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
