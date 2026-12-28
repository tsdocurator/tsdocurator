/**
 * @fileoverview
 * @summary The doc comment parser: one `/** ... *\/` comment in, one comment tree out.
 * @description
 * The parser works in three steps:
 *
 * ```text
 *   source --stripComment--> text --find block tags--> sections --parse each--> IDocComment
 *                               |                          |
 *                         offset map              body | @tag ... | @tag ...
 * ```
 *
 * 1. {@linkcode stripComment} removes the delimiters and line prefixes and keeps a map to
 *    the source offsets.
 * 2. A block tag starts only at the start of a line, outside a code fence, as in Javadoc.
 *    So `@webkrnl/core` in the import of an example, or `@media` in CSS, is not a tag.
 * 3. The body and each block tag are read by the syntax of the tag definition. Inline
 *    content has text, code spans, code fences and inline tags.
 *
 * The parser does not throw. It reports problems as diagnostics and continues.
 *
 * @example
 * Parse a comment and read its parameters
 * ```ts
 * const { comment, diagnostics } = parseDocComment('/** Adds two numbers.\n * @param a - The first. *\/');
 * comment.blocks[0]?.parameter?.name; // 'a'
 * diagnostics.length;                 // 0
 * ```
 *
 * @see {@linkcode TagRegistry}
 * @author MathAid
 */

import { stripComment } from './lines.ts';
import { parseReference, splitLinkContent } from './reference.ts';
import { TagRegistry } from './tags.ts';
import type {
  TDocDiagnosticCode,
  IBlockTagNode,
  ICodeFenceNode,
  IDocComment,
  IDocDiagnostic,
  TInlineNode,
  IInlineTagNode,
  ISourceRange,
  ITagName,
  ITypeExpression,
} from './types.ts';

/**
 * @summary The options of {@linkcode parseDocComment}.
 * @description
 * Give `start` and `end` to parse one comment inside a whole source file. The ranges of
 * the nodes are then offsets in the file.
 * @public
 */
export interface IParseOptions {
  /** The tag definitions to use. Default: a registry with the standard tags. */
  readonly registry?: TagRegistry;
  /** The offset of `/**` in the source. Default: `0`. */
  readonly start?: number;
  /** The offset after the closing delimiter. Default: the length of the source. */
  readonly end?: number;
}

/**
 * @summary The result of {@linkcode parseDocComment}.
 * @public
 */
export interface IParseResult {
  /** The comment tree. It is empty when the text is not a doc comment. */
  readonly comment: IDocComment;
  /** The problems that the parser found, in the order it found them. */
  readonly diagnostics: readonly IDocDiagnostic[];
}

/**
 * @summary The state of one parse: the stripped text, the offset map, the tags and the problems.
 */
interface IContext {
  /** The text of the comment, with no delimiters or line prefixes. */
  readonly doc: string;
  /** Maps an offset in `doc` to an offset in the source. */
  readonly toSource: (offset: number) => number;
  /** The tag definitions. */
  readonly registry: TagRegistry;
  /** The problems found so far. */
  readonly diagnostics: IDocDiagnostic[];
}

/**
 * @summary The start of a block tag in the stripped text.
 */
interface ITagStart {
  /** The offset of `@` in the stripped text. */
  readonly at: number;
  /** The tag name, without `@`. */
  readonly name: string;
}

/**
 * @summary The line that closes a code fence.
 */
interface IFenceLine {
  /** The offset of the first character of the line. */
  readonly lineStart: number;
  /** The offset of the end of the line. */
  readonly lineEnd: number;
}

/**
 * @summary The result of {@linkcode readType}.
 */
interface ITypeRead {
  /** The type expression, when there is one. */
  readonly type?: ITypeExpression;
  /** The offset after the type expression, or the start offset when there is none. */
  readonly next: number;
}

/**
 * @summary The result of {@linkcode readTagName}.
 */
interface INameRead {
  /** The name, when there is one. */
  readonly name?: ITagName;
  /** The offset after the name and after the optional `-` separator. */
  readonly next: number;
}

/**
 * @summary The parts of an `@example` that {@linkcode parseExample} reads.
 */
interface IExampleParts {
  /** The title, when there is one. */
  readonly title?: string;
  /** The code and the text after the title. */
  readonly content: TInlineNode[];
}

/**
 * @summary The registry that the parser uses when the options have none.
 * @type {TagRegistry}
 */
const DEFAULT_REGISTRY = new TagRegistry();

/**
 * @summary A line that opens or closes a code fence: three or more backticks or tildes.
 * @description Group 2 is the fence, group 3 the info text after it.
 * @type {RegExp}
 */
const FENCE = /^([ \t]*)(`{3,}|~{3,})(.*)$/;

/**
 * @summary A block tag at the start of a line, followed by white space, `{` or the end.
 * @description `@logged(` is not a tag, so a decorator in example code stays code.
 * @type {RegExp}
 */
const BLOCK_TAG = /^([ \t]*)@([A-Za-z][\w-]*)(?=\s|\{|$)/;

/**
 * @summary The pattern of a tag name.
 * @type {RegExp}
 */
const TAG_NAME = /^[A-Za-z][\w-]*/;

/**
 * @summary The characters that a backslash escapes in inline content.
 * @type {string}
 */
const ESCAPABLE = '{}@`\\';

/**
 * @summary Makes a source range from two offsets in the stripped text.
 * @param {IContext} context The parse state.
 * @param {number} start The first offset in the stripped text.
 * @param {number} end The offset after the last character in the stripped text.
 * @returns {ISourceRange} The range in the source.
 */
function rangeOf(context: IContext, start: number, end: number): ISourceRange {
  return { start: context.toSource(start), end: context.toSource(end) };
}

/**
 * @summary Adds a problem to the parse state.
 * @param {IContext} context The parse state.
 * @param {TDocDiagnosticCode} code The kind of problem.
 * @param {string} message The text for the user.
 * @param {number} start The first offset of the problem in the stripped text.
 * @param {number} end The offset after the problem in the stripped text.
 */
function report(
  context: IContext,
  code: TDocDiagnosticCode,
  message: string,
  start: number,
  end: number,
): void {
  const severity: IDocDiagnostic['severity'] =
    code === 'unclosed-inline-tag' ||
    code === 'unclosed-type' ||
    code === 'missing-name' ||
    code === 'not-a-doc-comment'
      ? 'error'
      : 'warning';
  context.diagnostics.push({ code, severity, message, range: rangeOf(context, start, end) });
}

/**
 * @summary Returns the offset of the end of the line that holds an offset.
 * @param {string} doc The stripped text.
 * @param {number} offset An offset in the line.
 * @param {number} limit The largest offset to return.
 * @returns {number} The offset of the next `\n`, or `limit`.
 */
function lineEnd(doc: string, offset: number, limit: number): number {
  const newline = doc.indexOf('\n', offset);
  return newline < 0 || newline > limit ? limit : newline;
}

/**
 * @summary Moves two offsets inward past white space.
 * @param {string} doc The stripped text.
 * @param {number} start The first offset.
 * @param {number} end The offset after the last character.
 * @returns {[number, number]} The trimmed offsets.
 */
function trim(doc: string, start: number, end: number): [number, number] {
  let first = start;
  let last = end;
  while (first < last && /\s/.test(doc[first] as string)) {
    first += 1;
  }
  while (last > first && /\s/.test(doc[last - 1] as string)) {
    last -= 1;
  }
  return [first, last];
}

/**
 * @summary Finds the block tags: a tag at the start of a line, outside a code fence.
 * @param {string} doc The stripped text.
 * @returns {ITagStart[]} The tag starts, in order.
 */
function findBlockTags(doc: string): ITagStart[] {
  const starts: ITagStart[] = [];
  let fence: string | undefined;
  let offset = 0;
  for (const line of doc.split('\n')) {
    const fenceMatch = FENCE.exec(line);
    if (fence !== undefined) {
      const marker = fenceMatch?.[2];
      if (
        marker !== undefined &&
        marker[0] === fence[0] &&
        marker.length >= fence.length &&
        (fenceMatch?.[3] ?? '').trim() === ''
      ) {
        fence = undefined;
      }
    } else if (fenceMatch !== null) {
      fence = fenceMatch[2];
    } else {
      const tag = BLOCK_TAG.exec(line);
      if (tag !== null) {
        starts.push({ at: offset + (tag[1] as string).length, name: tag[2] as string });
      }
    }
    offset += line.length + 1;
  }
  return starts;
}

/**
 * @summary Finds the line that closes a code fence.
 * @param {string} doc The stripped text.
 * @param {number} from The offset of the first line after the opening fence.
 * @param {number} limit The offset after the last character to search.
 * @param {string} marker The opening fence, for example three backticks.
 * @returns {IFenceLine | undefined} The closing line, or `undefined`.
 */
function closingFence(
  doc: string,
  from: number,
  limit: number,
  marker: string,
): IFenceLine | undefined {
  let start = from;
  while (start <= limit) {
    const end = lineEnd(doc, start, limit);
    const match = FENCE.exec(doc.slice(start, end));
    if (
      match !== null &&
      (match[2] as string)[0] === marker[0] &&
      (match[2] as string).length >= marker.length &&
      (match[3] as string).trim() === ''
    ) {
      return { lineStart: start, lineEnd: end };
    }
    if (end >= limit) {
      return undefined;
    }
    start = end + 1;
  }
  return undefined;
}

/**
 * @summary Finds the `}` that closes the `{` at an offset.
 * @description Nested braces count. A backslash escapes the next brace.
 * @param {string} doc The stripped text.
 * @param {number} open The offset of `{`.
 * @param {number} limit The offset after the last character to search.
 * @returns {number} The offset of the closing `}`, or `-1`.
 */
function closingBrace(doc: string, open: number, limit: number): number {
  let depth = 0;
  for (let index = open; index < limit; index += 1) {
    const char = doc[index];
    if (char === '\\') {
      index += 1;
    } else if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
    }
  }
  return -1;
}

/**
 * @summary Finds the next run of exactly `count` backticks.
 * @param {string} doc The stripped text.
 * @param {number} from The offset to start at.
 * @param {number} limit The offset after the last character to search.
 * @param {number} count The length of the run.
 * @returns {number} The offset of the run, or `-1`.
 */
function backtickRun(doc: string, from: number, limit: number, count: number): number {
  let index = from;
  while (index < limit) {
    if (doc[index] === '`') {
      let run = 0;
      while (index + run < limit && doc[index + run] === '`') {
        run += 1;
      }
      if (run === count) {
        return index;
      }
      index += run;
    } else {
      index += 1;
    }
  }
  return -1;
}

/**
 * @summary Reads an inline tag from `{@` to its `}`.
 * @param {IContext} context The parse state.
 * @param {number} open The offset of `{`.
 * @param {number} close The offset of the closing `}`.
 * @returns {TInlineNode} The inline tag, or a text node when the tag has no name.
 */
function parseInlineTag(context: IContext, open: number, close: number): TInlineNode {
  const { doc, registry } = context;
  const name = TAG_NAME.exec(doc.slice(open + 2, close))?.[0];
  if (name === undefined) {
    return {
      kind: 'text',
      text: doc.slice(open, close + 1),
      range: rangeOf(context, open, close + 1),
    };
  }
  const nameEnd = open + 2 + name.length;
  const raw = doc.slice(nameEnd, close);
  const definition = registry.get(name);
  if (definition === undefined) {
    report(
      context,
      'unknown-tag',
      `The inline tag "{@${name}}" is not known. Define it in tsdoc.json or in a tag plugin.`,
      open + 1,
      nameEnd,
    );
  } else if (!definition.placements.includes('inline')) {
    report(
      context,
      'wrong-placement',
      `"@${name}" is a block tag. Put it at the start of a line, not inside braces.`,
      open + 1,
      nameEnd,
    );
  }
  const node: IInlineTagNode = {
    kind: 'inlineTag',
    name,
    canonicalName: registry.canonical(name),
    content: raw.trim(),
    range: rangeOf(context, open, close + 1),
    nameRange: rangeOf(context, open + 1, nameEnd),
  };
  if (definition?.syntax !== 'reference' || raw.trim() === '') {
    return node;
  }
  const { target, targetStart, label } = splitLinkContent(raw);
  const targetOffset = nameEnd + targetStart;
  const result = parseReference(target, context.toSource(targetOffset));
  if (result.reference === undefined) {
    report(
      context,
      'malformed-reference',
      result.problem ?? 'The reference is not valid.',
      targetOffset,
      targetOffset + target.length,
    );
  }
  return {
    ...node,
    ...(result.reference === undefined ? {} : { reference: result.reference }),
    ...(label === undefined ? {} : { label }),
  };
}

/**
 * @summary Reads inline content: text, code spans, code fences and inline tags.
 * @param {IContext} context The parse state.
 * @param {number} start The first offset of the content.
 * @param {number} end The offset after the content.
 * @returns {TInlineNode[]} The nodes, in order.
 */
function parseInline(context: IContext, start: number, end: number): TInlineNode[] {
  const { doc } = context;
  const nodes: TInlineNode[] = [];
  let buffer = '';
  let bufferStart = start;
  const append = (text: string, at: number): void => {
    if (buffer === '') {
      bufferStart = at;
    }
    buffer += text;
  };
  const flush = (at: number): void => {
    if (buffer !== '') {
      nodes.push({ kind: 'text', text: buffer, range: rangeOf(context, bufferStart, at) });
      buffer = '';
    }
  };
  let index = start;
  while (index < end) {
    if (index === start || doc[index - 1] === '\n') {
      const end0 = lineEnd(doc, index, end);
      const fence = FENCE.exec(doc.slice(index, end0));
      if (fence !== null) {
        flush(index);
        const marker = fence[2] as string;
        const info = (fence[3] as string).trim();
        const codeStart = Math.min(end0 + 1, end);
        const close = closingFence(doc, codeStart, end, marker);
        if (close === undefined) {
          report(
            context,
            'unclosed-code-fence',
            'The code fence has no closing fence. The code runs to the end of the section.',
            index,
            end0,
          );
        }
        const codeEnd = close === undefined ? end : Math.max(codeStart, close.lineStart - 1);
        const nodeEnd = close === undefined ? end : close.lineEnd;
        const node: ICodeFenceNode = {
          kind: 'codeFence',
          fenced: true,
          info,
          language: info.split(/\s+/)[0] ?? '',
          code: doc.slice(codeStart, codeEnd),
          ...(fence[1] === '' ? {} : { indent: fence[1] as string }),
          range: rangeOf(context, index, nodeEnd),
        };
        nodes.push(node);
        index = nodeEnd < end && doc[nodeEnd] === '\n' ? nodeEnd + 1 : nodeEnd;
        continue;
      }
    }
    const char = doc[index] as string;
    if (char === '\\' && index + 1 < end && ESCAPABLE.includes(doc[index + 1] as string)) {
      append(doc[index + 1] as string, index);
      index += 2;
    } else if (char === '`') {
      let run = 0;
      while (index + run < end && doc[index + run] === '`') {
        run += 1;
      }
      const close = backtickRun(doc, index + run, end, run);
      if (close < 0) {
        append('`'.repeat(run), index);
        index += run;
        continue;
      }
      flush(index);
      let code = doc.slice(index + run, close);
      // CommonMark: one space at each end is removed when both are there and the code is not all spaces.
      if (code.length > 2 && code.startsWith(' ') && code.endsWith(' ') && code.trim() !== '') {
        code = code.slice(1, -1);
      }
      nodes.push({ kind: 'codeSpan', code, range: rangeOf(context, index, close + run) });
      index = close + run;
    } else if (char === '{' && doc[index + 1] === '@') {
      const close = closingBrace(doc, index, end);
      if (close < 0) {
        report(
          context,
          'unclosed-inline-tag',
          'The inline tag has no closing "}". The parser reads it as text.',
          index,
          index + 2,
        );
        append('{@', index);
        index += 2;
        continue;
      }
      flush(index);
      nodes.push(parseInlineTag(context, index, close));
      index = close + 1;
    } else {
      append(char, index);
      index += 1;
    }
  }
  flush(end);
  return nodes;
}

/**
 * @summary Skips spaces and tabs, and also line breaks when `lines` is `true`.
 * @param {string} doc The stripped text.
 * @param {number} offset The offset to start at.
 * @param {number} limit The largest offset to return.
 * @returns {number} The offset of the first other character, or `limit`.
 */
function skipSpace(doc: string, offset: number, limit: number): number {
  let index = offset;
  while (index < limit && /\s/.test(doc[index] as string)) {
    index += 1;
  }
  return index;
}

/**
 * @summary Reads an optional type expression in braces, such as `{string}`.
 * @description `{@` starts an inline tag, not a type, so it is not read here.
 * @param {IContext} context The parse state.
 * @param {number} offset The offset to start at.
 * @param {number} limit The offset after the section.
 * @returns {{ type?: ITypeExpression, next: number }} The type, when there is one, and the
 * offset after it.
 */
function readType(context: IContext, offset: number, limit: number): ITypeRead {
  const { doc } = context;
  const open = skipSpace(doc, offset, limit);
  if (doc[open] !== '{' || doc[open + 1] === '@') {
    return { next: offset };
  }
  const close = closingBrace(doc, open, limit);
  if (close < 0) {
    report(context, 'unclosed-type', 'The type expression has no closing "}".', open, open + 1);
    return { next: offset };
  }
  return {
    type: { text: doc.slice(open + 1, close).trim(), range: rangeOf(context, open, close + 1) },
    next: close + 1,
  };
}

/**
 * @summary Reads the name of a `@param`, `@template` or `@typedef`, with an optional `-` after it.
 * @description
 * A name in brackets, such as `[x=0]`, is optional and can have a default value. A Javadoc
 * type parameter, such as `<T>`, gives the name `T`. A comma after the name is removed.
 * @param {IContext} context The parse state.
 * @param {number} offset The offset to start at.
 * @param {number} limit The offset after the section.
 * @returns {{ name?: ITagName, next: number }} The name, when there is one, and the offset
 * after it and after the optional separator.
 */
function readTagName(context: IContext, offset: number, limit: number): INameRead {
  const { doc } = context;
  const start = skipSpace(doc, offset, limit);
  let name: ITagName | undefined;
  let next = start;
  if (doc[start] === '[') {
    let depth = 0;
    let close = -1;
    for (let index = start; index < limit; index += 1) {
      if (doc[index] === '[') {
        depth += 1;
      } else if (doc[index] === ']') {
        depth -= 1;
        if (depth === 0) {
          close = index;
          break;
        }
      }
    }
    if (close > start) {
      const inner = doc.slice(start + 1, close);
      const equals = inner.indexOf('=');
      const text = (equals < 0 ? inner : inner.slice(0, equals)).trim();
      if (text !== '') {
        name = {
          name: text,
          optional: true,
          ...(equals < 0 ? {} : { defaultValue: inner.slice(equals + 1).trim() }),
          range: rangeOf(context, start, close + 1),
        };
      }
      next = close + 1;
    }
  } else {
    const token = /^\S+/.exec(doc.slice(start, limit))?.[0] ?? '';
    const text = token.replace(/,$/, '').replace(/^<(.+)>$/, '$1');
    if (text !== '' && text !== '-' && !text.startsWith('{@')) {
      name = { name: text, optional: false, range: rangeOf(context, start, start + token.length) };
      next = start + token.length;
    }
  }
  // A TSDoc parameter puts "-" between the name and the text.
  const separator = skipSpace(doc, next, limit);
  if (name !== undefined && doc[separator] === '-' && /\s|^$/.test(doc[separator + 1] ?? '')) {
    next = separator + 1;
  }
  return name === undefined ? { next } : { name, next };
}

/**
 * @summary Finds the first line in a range that opens a code fence.
 * @param {string} doc The stripped text.
 * @param {number} start The first offset.
 * @param {number} end The offset after the range.
 * @returns {number} The offset of the fence line, or `-1`.
 */
function firstFence(doc: string, start: number, end: number): number {
  let index = start;
  while (index < end) {
    const end0 = lineEnd(doc, index, end);
    if (FENCE.test(doc.slice(index, end0))) {
      return index;
    }
    index = end0 + 1;
  }
  return -1;
}

/**
 * @summary Reads one block tag and its content.
 * @param {IContext} context The parse state.
 * @param {ITagStart} tag The tag start.
 * @param {number} sectionEnd The offset where the next block tag starts, or the end of the text.
 * @returns {IBlockTagNode} The block tag.
 */
function parseBlock(context: IContext, tag: ITagStart, sectionEnd: number): IBlockTagNode {
  const { doc, registry } = context;
  const nameEnd = tag.at + 1 + tag.name.length;
  const [contentStart, contentEnd] = trim(doc, nameEnd, sectionEnd);
  const definition = registry.get(tag.name);
  if (definition === undefined) {
    report(
      context,
      'unknown-tag',
      `The tag "@${tag.name}" is not known. Define it in tsdoc.json or in a tag plugin.`,
      tag.at,
      nameEnd,
    );
  } else if (!definition.placements.includes('block')) {
    report(
      context,
      'wrong-placement',
      `"@${tag.name}" is an inline tag. Write it as {@${tag.name} ...}.`,
      tag.at,
      nameEnd,
    );
  }
  const syntax = definition?.syntax ?? 'text';
  const base = {
    kind: 'blockTag' as const,
    name: tag.name,
    canonicalName: registry.canonical(tag.name),
    known: definition !== undefined,
    range: rangeOf(context, tag.at, Math.max(contentEnd, nameEnd)),
    nameRange: rangeOf(context, tag.at, nameEnd),
  };
  const inline = (from: number): TInlineNode[] => {
    const [first, last] = trim(doc, from, contentEnd);
    return parseInline(context, first, last);
  };

  switch (syntax) {
    case 'parameter':
    case 'type-parameter':
    case 'typedef': {
      const { type, next } = readType(context, contentStart, contentEnd);
      const named = readTagName(context, next, contentEnd);
      if (named.name === undefined) {
        report(context, 'missing-name', `The tag "@${tag.name}" has no name.`, tag.at, nameEnd);
      }
      return {
        ...base,
        ...(type === undefined ? {} : { type }),
        ...(named.name === undefined ? {} : { parameter: named.name }),
        content: inline(named.next),
      };
    }
    case 'typed-text':
    case 'value': {
      const { type, next } = readType(context, contentStart, contentEnd);
      return { ...base, ...(type === undefined ? {} : { type }), content: inline(next) };
    }
    case 'example':
      return { ...base, ...parseExample(context, contentStart, contentEnd) };
    case 'reference':
      return { ...base, ...parseReferenceBlock(context, tag, contentStart, contentEnd) };
    case 'modifier':
      if (contentStart < contentEnd) {
        report(
          context,
          'unexpected-content',
          `The tag "@${tag.name}" takes no content.`,
          contentStart,
          contentEnd,
        );
      }
      return { ...base, content: inline(contentStart) };
    default:
      return { ...base, content: inline(contentStart) };
  }
}

/**
 * @summary Reads the title and the code of an `@example`.
 * @description
 * With a code fence, the text before the fence is the title (the TSDoc style). With no
 * fence, all the content is code (the JSDoc style), and a `<caption>` gives the title.
 * @param {IContext} context The parse state.
 * @param {number} start The first offset of the content.
 * @param {number} end The offset after the content.
 * @returns {IExampleParts} The title and the content.
 */
function parseExample(context: IContext, start: number, end: number): IExampleParts {
  const { doc } = context;
  const fence = firstFence(doc, start, end);
  if (fence >= 0) {
    const title = doc.slice(start, fence).trim();
    const content = parseInline(context, fence, end);
    return title === '' ? { content } : { title, content };
  }
  let codeStart = start;
  let title: string | undefined;
  const caption = /^<caption>([\s\S]*?)<\/caption>/.exec(doc.slice(start, end));
  if (caption !== null) {
    title = (caption[1] as string).trim();
    codeStart = start + caption[0].length;
  }
  const [first, last] = trim(doc, codeStart, end);
  const content: TInlineNode[] =
    first < last
      ? [
          {
            kind: 'codeFence',
            fenced: false,
            info: '',
            language: '',
            code: doc.slice(first, last),
            range: rangeOf(context, first, last),
          },
        ]
      : [];
  return title === undefined || title === '' ? { content } : { title, content };
}

/**
 * @summary Reads a block tag with the `reference` syntax, such as `@see` or `@canonical`.
 * @description
 * The content can start with a reference, as in `@see PriorityQueue#peek the method`. It
 * can also be one code span (`` @see `Lifecycle` ``), an inline link, a Markdown link or a
 * quoted text. Only `@canonical` must be a reference, so only it reports a bad one.
 * @param {IContext} context The parse state.
 * @param {ITagStart} tag The tag start.
 * @param {number} start The first offset of the content.
 * @param {number} end The offset after the content.
 * @returns {{ reference?: IReference, content: TInlineNode[] }} The reference and the content.
 */
function parseReferenceBlock(
  context: IContext,
  tag: ITagStart,
  start: number,
  end: number,
): Pick<IBlockTagNode, 'reference' | 'content'> {
  const { doc, registry } = context;
  const text = doc.slice(start, end);
  const content = parseInline(context, start, end);
  if (text === '' || /^(?:\{@|\[|<|")/.test(text)) {
    return { content };
  }
  const span = /^(`+)([^`]+)\1$/.exec(text);
  if (span !== null) {
    const inner = (span[2] as string).trim();
    const result = parseReference(inner, context.toSource(start + text.indexOf(inner)));
    return result.reference === undefined ? { content } : { reference: result.reference, content };
  }
  const { target, targetStart } = splitLinkContent(text);
  const targetOffset = start + targetStart;
  const result = parseReference(target, context.toSource(targetOffset));
  if (result.reference === undefined) {
    if (registry.canonical(tag.name) === 'canonical') {
      report(
        context,
        'malformed-reference',
        result.problem ?? 'The reference is not valid.',
        targetOffset,
        targetOffset + target.length,
      );
    }
    return { content };
  }
  const [first, last] = trim(doc, targetOffset + target.length, end);
  return { reference: result.reference, content: parseInline(context, first, last) };
}

/**
 * @summary Parses one doc comment into a comment tree.
 *
 * @description
 * The function reads the part of `source` from `options.start` to `options.end`. That part
 * must be one `/** ... *\/` comment. The function returns an {@linkcode IDocComment} and a
 * list of {@linkcode IDocDiagnostic} problems. It does not throw: when the part is not a
 * doc comment, the comment is empty and the list has one `not-a-doc-comment` problem.
 *
 * The extractor (milestone M2) calls this function for each doc comment of each symbol,
 * with the whole file as `source`, so the node ranges are offsets in the file. Give a
 * {@linkcode TagRegistry} with the tags of a `tsdoc.json` file or of tag plugins in
 * `options.registry`.
 *
 * @example
 * Example 1: A comment with a body and block tags
 * ```ts
 * const { comment } = parseDocComment([
 *   '/**',
 *   ' * Adds a value. See {@link PriorityQueue#peek}.',
 *   ' * @param {T} item - The value.',
 *   ' * @returns Nothing.',
 *   ' *\/',
 * ].join('\n'));
 * comment.blocks.map((block) => block.canonicalName); // ['param', 'returns']
 * ```
 *
 * @example
 * Example 2: One comment inside a file
 * ```ts
 * const file = readFileSync('queue.ts', 'utf8');
 * const result = parseDocComment(file, { start: 120, end: 342 });
 * result.comment.range; // { start: 120, end: 342 }
 * ```
 *
 * @example
 * Example 3: A custom tag
 * ```ts
 * const registry = new TagRegistry();
 * registry.define({ name: 'route', syntax: 'text', placements: ['block'], standards: ['custom'] });
 * parseDocComment('/** @route /home *\/', { registry }).diagnostics; // []
 * ```
 *
 * @param {string} source The source text.
 * @param {IParseOptions} [options={}] The registry and the offsets of the comment.
 * @returns {IParseResult} The comment tree and the problems.
 *
 * @public
 */
export function parseDocComment(source: string, options: IParseOptions = {}): IParseResult {
  const start = options.start ?? 0;
  const end = options.end ?? source.length;
  const stripped = stripComment(source, start, end);
  if (stripped === undefined) {
    const range = { start, end };
    return {
      comment: { kind: 'docComment', body: [], blocks: [], range },
      diagnostics: [
        {
          code: 'not-a-doc-comment',
          severity: 'error',
          message: 'The text is not a doc comment. A doc comment starts with "/**".',
          range,
        },
      ],
    };
  }
  const context: IContext = {
    doc: stripped.text,
    toSource: stripped.toSource,
    registry: options.registry ?? DEFAULT_REGISTRY,
    diagnostics: [],
  };
  const tags = findBlockTags(context.doc);
  const [bodyStart, bodyEnd] = trim(context.doc, 0, tags[0]?.at ?? context.doc.length);
  const body = parseInline(context, bodyStart, bodyEnd);
  const blocks = tags.map((tag, index) =>
    parseBlock(context, tag, tags[index + 1]?.at ?? context.doc.length),
  );
  return {
    comment: { kind: 'docComment', body, blocks, range: { start, end } },
    diagnostics: context.diagnostics,
  };
}
