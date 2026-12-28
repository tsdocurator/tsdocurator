/**
 * @fileoverview
 * @summary Tests of the HTML of doc comments with their Markdown, and of the plain-text summary of the hover cards.
 * @author MathAid
 */

import { parseDocComment } from '@tsdocurator/core/doctree';
import { describe, expect, it } from 'vitest';

import {
  descriptionHtml,
  shortSummaryHtml,
  summaryHtml,
  summaryText,
  type IRenderContext,
} from '../src/render-doc/index.ts';

/**
 * @summary Parses a doc comment and returns its tree.
 * @param {string} source The comment, with `/**` and `*\/`.
 * @returns {ReturnType<typeof parseDocComment>['comment']} The comment tree.
 */
function doc(source: string): ReturnType<typeof parseDocComment>['comment'] {
  return parseDocComment(source).comment;
}

/**
 * @summary A context with one symbol, `Queue`, for every link.
 * @type {IRenderContext}
 */
const CONTEXT: IRenderContext = {
  file: 'src/queue.ts',
  linkAt: () => ({ ref: 'src/queue.ts:Queue' }),
  href: () => 'Queue.html',
};

describe('the Markdown of a doc comment', () => {
  it('renders a list with tags, emphasis and an indented code block', () => {
    const comment = doc(`/**
 * The steps:
 *
 * 1. Make a {@link Queue}.
 *    \`\`\`ts
 *    new Queue();
 *    \`\`\`
 * 2. Add a **value** of \`T\`.
 */`);
    const html = summaryHtml(comment, CONTEXT);
    expect(html).toMatch(/^<p>The steps:<\/p><ol class="tdc-md"><li>Make a /);
    expect(html).toContain('<a href="Queue.html"><code>Queue</code></a>');
    expect(html).toMatch(
      /<pre[^>]*><code><span class="tdc-keyword">new<\/span> <span class="tdc-name">Queue<\/span>\(\);\s*<\/code><\/pre>/,
    );
    // The code block is in the first item, so the second item is in the same list.
    expect(html.match(/<ol/g)).toHaveLength(1);
    expect(html).toContain('<li>Add a <strong>value</strong> of <code>T</code>.</li>');
  });

  it('renders a table with a link in a cell', () => {
    const comment = doc(
      '/**\n * @description\n * | Class | Use |\n * | --- | --- |\n * | {@linkcode Queue} | Order |\n */',
    );
    expect(descriptionHtml(comment, CONTEXT)).toContain(
      '<td><a href="Queue.html"><code>Queue</code></a></td><td>Order</td>',
    );
  });

  it('keeps escaped marks and generic types as text', () => {
    const html = summaryHtml(
      doc('/** A \\`tick\\` and a Promise<T>, not {\\@link X}. */'),
      CONTEXT,
    );
    expect(html).toBe('<p>A `tick` and a Promise&lt;T&gt;, not {@link X}.</p>');
  });

  it('shows only the first block in a row of a list', () => {
    expect(shortSummaryHtml(doc('/**\n * First.\n *\n * - Second\n */'), CONTEXT)).toBe(
      '<p>First.</p>',
    );
  });

  it('shows the HTML of a translation as text, and the HTML of a fallback as HTML', () => {
    const comment = doc('/** Press <kbd>Esc</kbd>. */');
    const french = { ...CONTEXT, locale: 'fr', sourceLocale: 'en' };
    expect(summaryHtml(comment, { ...french, untranslated: () => false })).toBe(
      '<p>Press &lt;kbd&gt;Esc&lt;/kbd&gt;.</p>',
    );
    expect(
      summaryHtml(comment, { ...french, untranslated: () => true, untranslatedNote: 'Note' }),
    ).toBe('<p lang="en" dir="ltr" data-untranslated="Note">Press <kbd>Esc</kbd>.</p>');
    expect(summaryHtml(comment, { ...CONTEXT, locale: 'en', sourceLocale: 'en' })).toBe(
      '<p>Press <kbd>Esc</kbd>.</p>',
    );
  });
});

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
