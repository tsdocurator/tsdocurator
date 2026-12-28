/**
 * @fileoverview
 * @summary The helpers of the Markdown of a comment.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import type StateInline from 'markdown-it/lib/rules_inline/state_inline.mjs';
import type Token from 'markdown-it/lib/token.mjs';

import { TOKEN_TYPE } from '../markdown-parser/markdown-parser.const.ts';
import { escape } from '../resources.utils.ts';
import { FORMATTING, PLACEHOLDER, TAG, VOID } from './comment-markdown.const.ts';
import type { ICommentEnv } from './comment-markdown.types.ts';

/**
 * @summary Returns the Markdown text that stands for a part of a comment that is HTML already.
 * @param {number} index The position of the part in `parts`.
 * @returns {string} The placeholder.
 * @public
 */
export function commentPlaceholder(index: number): string {
  return `{\uE000${index}}`;
}

/**
 * @summary The inline rule of placeholders.
 * @param {StateInline} state The inline state.
 * @param {boolean} silent `true` to check only.
 * @returns {boolean} `true` when a placeholder starts here.
 */
export function placeholderRule(state: StateInline, silent: boolean): boolean {
  if (state.src.charCodeAt(state.pos) !== 0x7b) {
    return false;
  }
  const match = PLACEHOLDER.exec(state.src.slice(state.pos, state.pos + 16));
  if (match === null) {
    return false;
  }
  if (!silent) {
    state.push(TOKEN_TYPE.PART, '', 0).content = match[1] as string;
  }
  state.pos += match[0].length;
  return true;
}

/**
 * @summary Writes raw HTML of a comment: the tags of closed formatting elements stay, and others become text.
 * @param {string} content The raw HTML.
 * @param {ICommentEnv} env The state of the render.
 * @returns {string} The HTML.
 */
export function formattingOnly(content: string, env: ICommentEnv): string {
  const kept = (name: string): boolean => FORMATTING.includes(name) && !env.unbalanced.has(name);
  if ([...content.matchAll(TAG)].some((match) => !kept(match[2] as string))) {
    return escape(content);
  }
  return content;
}

/**
 * @summary Finds the elements whose opening and closing tags do not match in number.
 * @param {readonly Token[]} tokens The tokens of the comment.
 * @returns {Set<string>} The names of the elements.
 */
export function unbalancedElements(tokens: readonly Token[]): Set<string> {
  const depth = new Map<string, number>();
  const read = (list: readonly Token[]): void => {
    for (const token of list) {
      if (token.type === TOKEN_TYPE.HTML_INLINE || token.type === TOKEN_TYPE.HTML_BLOCK) {
        for (const match of token.content.matchAll(TAG)) {
          const name = match[2] as string;
          if (!VOID.includes(name)) {
            depth.set(name, (depth.get(name) ?? 0) + (match[1] === '/' ? -1 : 1));
          }
        }
      }
      read(token.children ?? []);
    }
  };
  read(tokens);
  return new Set([...depth].filter(([, count]) => count !== 0).map(([name]) => name));
}

/**
 * @summary Returns the position after the first block of a list of tokens.
 * @param {readonly Token[]} tokens The tokens.
 * @returns {number} The number of tokens of the first block.
 */
export function firstBlockEnd(tokens: readonly Token[]): number {
  let depth = 0;
  for (const [index, token] of tokens.entries()) {
    depth += token.nesting;
    if (depth === 0) {
      return index + 1;
    }
  }
  return tokens.length;
}
