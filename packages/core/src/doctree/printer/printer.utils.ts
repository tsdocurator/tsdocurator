/**
 * @fileoverview
 * @summary The helpers of the printer of doc comments.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

/**
 * @summary Escapes text so the parser reads it as the same text.
 * @param {string} text The text of a text node.
 * @returns {string} The escaped text.
 */
export function escapeText(text: string): string {
  return text
    .replace(/\\(?=[{}@`\\])/g, '\\\\')
    .replace(/\{@/g, '\\{@')
    .replace(/`/g, '\\`')
    .replace(/(^|\n)([ \t]*)@/g, '$1$2\\@');
}

/**
 * @summary Writes a code span with enough backticks for the code inside.
 * @param {string} code The code.
 * @returns {string} The code span.
 */
export function printCodeSpan(code: string): string {
  const longest = Math.max(0, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  const pad =
    code.startsWith('`') ||
    code.endsWith('`') ||
    (code.startsWith(' ') && code.endsWith(' ') && code.trim() !== '');
  return pad ? `${fence} ${code} ${fence}` : `${fence}${code}${fence}`;
}
