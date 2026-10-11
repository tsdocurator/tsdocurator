/**
 * @fileoverview
 * @summary Tests of the plain-text summary of the hover cards.
 * @author MathAid
 */

import { parseDocComment } from '@altjsdoc/core/doctree';
import { describe, expect, it } from 'vitest';

import { summaryText } from '../src/render-doc.ts';

/**
 * @summary Parses a doc comment and returns its tree.
 * @param {string} source The comment, with `/**` and `*\/`.
 * @returns {ReturnType<typeof parseDocComment>['comment']} The comment tree.
 */
function doc(source: string): ReturnType<typeof parseDocComment>['comment'] {
  return parseDocComment(source).comment;
}

describe('summaryText', () => {
  it('keeps text, code spans and link labels, and stops at the first empty line', () => {
    const comment = doc(`/**
 * Returns the \`first\` value. See {@link Queue.dequeue the dequeue method}
 * and {@linkcode Queue}.
 *
 * The second paragraph is not in the card.
 */`);
    expect(summaryText(comment)).toBe('Returns the first value. See the dequeue method and Queue.');
  });

  it('reads the @summary block of the jsdoc-writer style', () => {
    expect(summaryText(doc('/**\n * @summary A queue.\n * @description More.\n */'))).toBe(
      'A queue.',
    );
  });

  it('leaves out code fences and shortens long text', () => {
    const comment = doc('/**\n * Short text.\n * ```ts\n * code();\n * ```\n */');
    expect(summaryText(comment)).toBe('Short text.');
    expect(summaryText(doc(`/** ${'word '.repeat(20)} */`), 12)).toBe('word word w…');
  });

  it('returns an empty text for no comment', () => {
    expect(summaryText(undefined)).toBe('');
  });
});
