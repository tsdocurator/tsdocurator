/**
 * @fileoverview
 * @summary The helpers of the parser of doc comments.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { SEVERITY } from '../../model/model.const.ts';
import type { IDocDiagnostic, ISourceRange, TDocDiagnosticCode } from '../doctree.types.ts';
import { BLOCK_TAG, FENCE } from './parser.const.ts';
import type { IContext, IFenceLine, ITagStart } from './parser.types.ts';

/**
 * @summary Makes a source range from two offsets in the stripped text.
 * @param {IContext} context The parse state.
 * @param {number} start The first offset in the stripped text.
 * @param {number} end The offset after the last character in the stripped text.
 * @returns {ISourceRange} The range in the source.
 */
export function rangeOf(context: IContext, start: number, end: number): ISourceRange {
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
export function report(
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
      ? SEVERITY.ERROR
      : SEVERITY.WARNING;
  context.diagnostics.push({ code, severity, message, range: rangeOf(context, start, end) });
}

/**
 * @summary Returns the offset of the end of the line that holds an offset.
 * @param {string} doc The stripped text.
 * @param {number} offset An offset in the line.
 * @param {number} limit The largest offset to return.
 * @returns {number} The offset of the next `\n`, or `limit`.
 */
export function lineEnd(doc: string, offset: number, limit: number): number {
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
export function trim(doc: string, start: number, end: number): [number, number] {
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
export function findBlockTags(doc: string): ITagStart[] {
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
export function closingFence(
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
export function closingBrace(doc: string, open: number, limit: number): number {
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
export function backtickRun(doc: string, from: number, limit: number, count: number): number {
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
 * @summary Skips spaces and tabs, and also line breaks when `lines` is `true`.
 * @param {string} doc The stripped text.
 * @param {number} offset The offset to start at.
 * @param {number} limit The largest offset to return.
 * @returns {number} The offset of the first other character, or `limit`.
 */
export function skipSpace(doc: string, offset: number, limit: number): number {
  let index = offset;
  while (index < limit && /\s/.test(doc[index] as string)) {
    index += 1;
  }
  return index;
}

/**
 * @summary Finds the first line in a range that opens a code fence.
 * @param {string} doc The stripped text.
 * @param {number} start The first offset.
 * @param {number} end The offset after the range.
 * @returns {number} The offset of the fence line, or `-1`.
 */
export function firstFence(doc: string, start: number, end: number): number {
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
