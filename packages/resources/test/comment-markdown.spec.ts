/**
 * @fileoverview
 * @summary Tests of the Markdown of doc comments: the blocks, the placeholders, the HTML, and the plain text of the cards.
 * @author MathAid
 */

import { describe, expect, it } from 'vitest';

import { commentMarkdownText, commentPlaceholder, renderCommentMarkdown } from '../src/index.ts';

/**
 * @summary Renders a comment with no placeholder.
 * @param {string} source The Markdown.
 * @returns {string} The HTML.
 */
function html(source: string): string {
  return renderCommentMarkdown(source, { parts: [] });
}

describe('renderCommentMarkdown', () => {
  it('renders lists, tables, quotes, emphasis and headings', () => {
    expect(html('The steps:\n\n- One\n- *Two*\n  - Deep')).toBe(
      '<p>The steps:</p><ul class="tdc-md"><li>One</li><li><em>Two</em><ul class="tdc-md"><li>Deep</li></ul></li></ul>',
    );
    expect(html('| Key | Value |\n| --- | --- |\n| a | `1` |')).toMatch(
      /<table[^>]*><thead><tr><th>Key<\/th><th>Value<\/th><\/tr><\/thead><tbody><tr><td>a<\/td><td><code>1<\/code><\/td>/,
    );
    expect(html('> A quote.')).toBe('<blockquote class="tdc-md"><p>A quote.</p></blockquote>');
    expect(html('# Title\n\n## Part')).toBe(
      '<h4 class="tdc-md">Title</h4><h5 class="tdc-md">Part</h5>',
    );
  });

  it('puts the parts in the place of the placeholders, also in lists, emphasis and tables', () => {
    const link = '<a href="Queue.html"><code>Queue</code></a>';
    const at = commentPlaceholder(0);
    const out = renderCommentMarkdown(`- See **${at}**.\n\n| A |\n| - |\n| ${at} |`, {
      parts: [link],
    });
    expect(out).toContain(`<li>See <strong>${link}</strong>.</li>`);
    expect(out).toContain(`<td>${link}</td>`);
  });

  it('keeps a generic type as text, and the formatting elements as elements', () => {
    expect(html('Returns a Promise<T> or Array<a>.')).toBe(
      '<p>Returns a Promise&lt;T&gt; or Array&lt;a&gt;.</p>',
    );
    expect(html('Press <kbd>Esc</kbd>.<br>Then wait.')).toBe(
      '<p>Press <kbd>Esc</kbd>.<br>Then wait.</p>',
    );
    expect(html('<ul>\n<li>One</li>\n</ul>')).toBe('<ul><li>One</li></ul>');
    expect(html('<script>alert(1)</script>')).not.toContain('<script');
    expect(html('An <b>open element.')).toBe('<p>An &lt;b&gt;open element.</p>');
  });

  it('shows all HTML of a translation as text', () => {
    const out = renderCommentMarkdown('<b>Gras</b> <img src=x onerror=alert(1)>', {
      parts: [],
      html: false,
    });
    expect(out).toBe('<p>&lt;b&gt;Gras&lt;/b&gt; &lt;img src=x onerror=alert(1)&gt;</p>');
  });

  it('does not make a link of a script address', () => {
    expect(html('[run](javascript:alert(1))')).not.toContain('<a');
  });

  it('gives each top-level block the attributes, and can stop after the first block', () => {
    expect(
      renderCommentMarkdown('One.\n\n- Two', { parts: [], attributes: { lang: 'en', dir: 'ltr' } }),
    ).toBe(
      '<p lang="en" dir="ltr">One.</p><ul class="tdc-md" lang="en" dir="ltr"><li>Two</li></ul>',
    );
    expect(renderCommentMarkdown('- One\n- Two\n\nThree.', { parts: [], first: true })).toBe(
      '<ul class="tdc-md"><li>One</li><li>Two</li></ul>',
    );
  });

  it('joins the lines of a paragraph, and leaves the lines of code as they are', () => {
    expect(html('One\ntwo.')).toBe('<p>One two.</p>');
    expect(html('```html\n<a>\n\n<b>\n```')).toContain('&lt;a&gt;\n\n&lt;b&gt;');
  });

  it('keeps each line break of a code block with colors (B-005)', () => {
    const code = "size('a'); // 1\nsize('b'); // 1\n\n// Two.\nconst two = 2;";
    const result = html(`Text.\n\n\`\`\`ts\n${code}\n\`\`\`\n\nMore.`);
    const [, block = ''] = /<code>(.*)<\/code>/s.exec(result) ?? [];
    expect(block.replace(/<[^>]+>/g, '')).toBe(`${code}\n`);
    expect(result.startsWith('<p>Text.</p><pre')).toBe(true);
    expect(result.endsWith('</pre><p>More.</p>')).toBe(true);
  });
});

describe('commentMarkdownText', () => {
  it('returns the text of the first paragraph with no marks', () => {
    expect(commentMarkdownText('The **first**\nvalue of `queue`.\n\nMore.', [])).toBe(
      'The first value of queue.',
    );
    expect(commentMarkdownText(`See ${commentPlaceholder(0)}.`, ['Queue'])).toBe('See Queue.');
    expect(commentMarkdownText('Press <kbd>Esc</kbd> for Promise<T>.', [])).toBe(
      'Press Esc for Promise<T>.',
    );
    expect(commentMarkdownText('```ts\ncode();\n```', [])).toBe('');
  });
});
