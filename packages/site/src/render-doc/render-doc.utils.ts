/**
 * @fileoverview
 * @summary The helpers of the HTML of a comment.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { NODE_KIND, type TInlineNode } from '@tsdocurator/core/doctree';

/**
 * @summary Writes a code span with enough backticks for the code in it.
 * @param {string} code The code.
 * @returns {string} The Markdown.
 */
export function codeSpanMarkdown(code: string): string {
  const longest = Math.max(0, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  const ticks = '`'.repeat(longest + 1);
  const pad = /^`|`$/.test(code) || (/^ .* $/s.test(code) && code.trim() !== '') ? ' ' : '';
  return `${ticks}${pad}${code}${pad}${ticks}`;
}

/**
 * @summary Tells if inline nodes have any text other than white space.
 * @param {readonly TInlineNode[]} nodes The nodes.
 * @returns {boolean} `true` when there is content.
 */
export function hasContent(nodes: readonly TInlineNode[]): boolean {
  return nodes.some((node) => node.kind !== NODE_KIND.TEXT || node.text.trim() !== '');
}
