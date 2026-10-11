/**
 * @fileoverview
 * @summary Removes the comment delimiters and line prefixes, and maps offsets back to the source.
 * @description
 * A doc comment in the source has delimiters and a ` * ` prefix on each line. The parser
 * reads the text without them. This file makes that text and a function that maps each
 * offset of the text back to an offset in the source, so every node gets a source range.
 *
 * ```text
 *   source:   /**\n   * First line.\n   *   indented\n   *\/
 *   text:     "First line.\n  indented"
 *   map:      text offset 0 --> source offset of "F"
 * ```
 *
 * A line that starts with `*` loses the white space before the `*`, the `*`, and one
 * space after it, as in Javadoc. More spaces stay, so indented code keeps its indentation.
 * In a comment with no `*` prefixes, the lines lose the indentation that they all share.
 *
 * @example
 * Strip a comment and map an offset
 * ```ts
 * const stripped = stripComment('/** A note. *\/')!;
 * stripped.text;          // 'A note.'
 * stripped.toSource(0);   // 4
 * ```
 * @author MathAid
 */

/**
 * @summary The text of a doc comment with no delimiters or prefixes, and its offset map.
 * @description
 * `text` joins the lines with `\n`. `toSource` maps an offset in `text` to an offset in
 * the source that {@linkcode stripComment} got.
 * @public
 */
export interface ICommentText {
  /** The text of the comment, with no delimiters or line prefixes. */
  readonly text: string;
  /** Maps an offset in `text` to an offset in the source. */
  readonly toSource: (offset: number) => number;
}

/**
 * @summary One line of the stripped text and the source offset of its first character.
 */
interface ILine {
  /** The text of the line, with no prefix. */
  readonly text: string;
  /** The source offset of the first character of `text`. */
  readonly sourceStart: number;
}

/**
 * @summary One line of the comment while {@linkcode stripComment} reads it.
 */
interface IRawLine {
  /** The text of the line, with the prefix removed when it has one. */
  text: string;
  /** The source offset of the first character of `text`. */
  sourceStart: number;
  /** `true` when the line had a `*` prefix. */
  starred: boolean;
}

/**
 * @summary Removes the delimiters and line prefixes of a doc comment.
 *
 * @description
 * The function reads the part of `source` from `start` to `end`. That part must start
 * with `/**` and end with the closing delimiter. The function returns the text inside,
 * with the ` * ` prefix of each line removed, and a function that maps offsets. It returns
 * `undefined` when the part is not a doc comment, for example a `/* *\/` comment.
 *
 * The parser calls this function first. The extractor (milestone M2) gives it the whole
 * source file and the offsets of one comment, so the ranges are offsets in the file.
 *
 * @example
 * Example 1: A comment with prefixes
 * ```ts
 * stripComment('/**\n * One.\n *   Two.\n *\/')!.text; // 'One.\n  Two.'
 * ```
 *
 * @example
 * Example 2: A comment inside a file
 * ```ts
 * const file = 'const a = 1;\n/** The b. *\/\nconst b = 2;';
 * const stripped = stripComment(file, 13, 27)!;
 * stripped.toSource(0); // 17, the offset of "T" in the file
 * ```
 *
 * @example
 * Example 3: Not a doc comment
 * ```ts
 * stripComment('/* plain *\/'); // undefined
 * ```
 *
 * @param {string} source The source text.
 * @param {number} [start=0] The offset of `/**` in `source`.
 * @param {number} [end=source.length] The offset after the closing delimiter.
 * @returns {ICommentText | undefined} The stripped text and its map, or `undefined`.
 *
 * @public
 */
export function stripComment(
  source: string,
  start = 0,
  end = source.length,
): ICommentText | undefined {
  if (end - start < 5 || !source.startsWith('/**', start) || !source.startsWith('*/', end - 2)) {
    return undefined;
  }
  // `/**/` is an empty block comment, not a doc comment.
  if (source.startsWith('/**/', start)) {
    return undefined;
  }
  const innerStart = start + 3;
  const innerEnd = end - 2;
  const lines: IRawLine[] = [];
  let lineStart = innerStart;
  while (lineStart <= innerEnd) {
    let lineEnd = source.indexOf('\n', lineStart);
    if (lineEnd < 0 || lineEnd > innerEnd) {
      lineEnd = innerEnd;
    }
    const contentEnd = lineEnd > lineStart && source[lineEnd - 1] === '\r' ? lineEnd - 1 : lineEnd;
    let position = lineStart;
    while (position < contentEnd && (source[position] === ' ' || source[position] === '\t')) {
      position += 1;
    }
    let starred = false;
    if (lines.length > 0 && source[position] === '*') {
      starred = true;
      position += 1;
      if (source[position] === ' ') {
        position += 1;
      }
    } else if (lines.length > 0) {
      // Keep the white space of a line with no prefix; the common indentation goes later.
      position = lineStart;
    }
    lines.push({ text: source.slice(position, contentEnd), sourceStart: position, starred });
    lineStart = lineEnd + 1;
  }

  // Lines with no prefix lose the indentation that they all share.
  const plain = lines.slice(1).filter((line) => !line.starred && line.text.trim() !== '');
  const shared =
    plain.length === 0
      ? 0
      : Math.min(...plain.map((line) => /^[ \t]*/.exec(line.text)?.[0].length ?? 0));
  const result: ILine[] = lines.map((line, index) => {
    if (index === 0 || line.starred) {
      return { text: line.text, sourceStart: line.sourceStart };
    }
    const cut = Math.min(shared, /^[ \t]*/.exec(line.text)?.[0].length ?? 0);
    return { text: line.text.slice(cut), sourceStart: line.sourceStart + cut };
  });
  const last = result.length - 1;
  const lastLine = result[last] as ILine;
  result[last] = { text: lastLine.text.trimEnd(), sourceStart: lastLine.sourceStart };

  const textStarts: number[] = [];
  let offset = 0;
  for (const line of result) {
    textStarts.push(offset);
    offset += line.text.length + 1;
  }
  return {
    text: result.map((line) => line.text).join('\n'),
    toSource(textOffset: number): number {
      // Binary search for the line that holds the offset.
      let low = 0;
      let high = textStarts.length - 1;
      while (low < high) {
        const middle = (low + high + 1) >> 1;
        if ((textStarts[middle] as number) <= textOffset) {
          low = middle;
        } else {
          high = middle - 1;
        }
      }
      const line = result[low] as ILine;
      const column = Math.min(textOffset - (textStarts[low] as number), line.text.length);
      return line.sourceStart + column;
    },
  };
}
