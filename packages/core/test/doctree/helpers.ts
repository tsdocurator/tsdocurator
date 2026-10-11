/**
 * @fileoverview
 * @summary Helpers for the comment tree tests.
 * @description
 * The round-trip tests compare two trees with no source ranges, because a printed comment
 * has other offsets than the original. {@linkcode withoutRanges} removes them. The other
 * helpers make short comments for the tests.
 * @author MathAid
 */

import { parseDocComment, type IParseResult } from '../../src/doctree/index.ts';

/**
 * @summary The keys that hold source ranges.
 * @type {ReadonlySet<string>}
 */
const RANGE_KEYS: ReadonlySet<string> = new Set(['range', 'nameRange']);

/**
 * @summary Returns a deep copy of a value with every `range` and `nameRange` removed.
 * @param {unknown} value The value to copy.
 * @returns {unknown} The copy.
 */
export function withoutRanges(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(withoutRanges);
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !RANGE_KEYS.has(key))
        .map(([key, entry]) => [key, withoutRanges(entry)]),
    );
  }
  return value;
}

/**
 * @summary Makes a doc comment from lines, with the usual ` * ` prefixes.
 * @param {...string} lines The lines of the comment.
 * @returns {string} The comment text.
 */
export function comment(...lines: string[]): string {
  return ['/**', ...lines.map((line) => (line === '' ? ' *' : ` * ${line}`)), ' */'].join('\n');
}

/**
 * @summary Parses a comment made from lines.
 * @param {...string} lines The lines of the comment.
 * @returns {IParseResult} The parse result.
 */
export function parseLines(...lines: string[]): IParseResult {
  return parseDocComment(comment(...lines));
}
