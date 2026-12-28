/**
 * @fileoverview
 * @summary Tests of the code colors: the role of each part, the text of the code, and the languages with no grammar.
 * @author MathAid
 */

import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { escape } from '../src/resources.utils.ts';
import { highlightCode, renderMarkdown } from '../src/index.ts';

/**
 * @summary Returns the parts of a role.
 * @param {string} html The HTML of the code.
 * @param {string} role The role, such as `keyword`.
 * @returns {string[]} The HTML of each part.
 */
const parts = (html: string, role: string): string[] =>
  [...html.matchAll(new RegExp(`<span class="tdc-${role}">([^<]*)</span>`, 'g'))].map(
    ([, text]) => text ?? '',
  );

/**
 * @summary Removes the spans.
 * @param {string} html The HTML of the code.
 * @returns {string} The escaped text.
 */
const textOf = (html: string): string => html.replace(/<\/?span[^>]*>/g, '');

/**
 * @summary TypeScript with a part of each role.
 * @type {string}
 */
const TYPESCRIPT = `/** Adds
 * a value. */
import { size } from '@fx/queue';
const queue: Queue<number> = make(\`\${size} < 2\`);
if (queue.peek() === undefined) throw 1;
`;

describe('highlightCode', () => {
  it('gives each part of TypeScript the class of its role', () => {
    const html = highlightCode(TYPESCRIPT, 'ts');
    expect(parts(html, 'comment')).toEqual(['/** Adds\n * a value. */']);
    expect(parts(html, 'control')).toEqual(['import', 'from', 'if', 'throw']);
    expect(parts(html, 'keyword')).toEqual(['const', 'undefined']);
    expect(parts(html, 'type')).toEqual(['Queue', 'number']);
    expect(parts(html, 'name')).toEqual(['make', 'peek']);
    expect(parts(html, 'param')).toEqual(['size', 'queue', 'size', 'queue']);
    expect(parts(html, 'number')).toEqual(['1']);
    expect(parts(html, 'string').join('')).toContain('@fx/queue');
  });

  it('writes no color, no style and no class of Shiki', () => {
    const tags = highlightCode(TYPESCRIPT, 'ts').match(/<[^>]*>/g) ?? [];
    expect(tags.filter((tag) => !/^(?:<\/span>|<span class="tdc-[a-z]+">)$/.test(tag))).toEqual([]);
  });

  it.each([
    ['typescript', TYPESCRIPT],
    ['tsx', 'const a = <Box size={1}>{"x"} & y</Box>;'],
    ['js', 'let a = /<b>/g;\n\n\n  // end  \n'],
    [
      'vue',
      '<script setup lang="ts">\nconst a = 1;\n</script>\n<template><p>{{ a }}</p></template>',
    ],
    ['json', '{ "a": [1, true, null] }'],
    ['yaml', 'a:\n  - b # c'],
    ['bash', 'pnpm add -D "x" && cd a | grep b'],
    ['powershell', 'Get-Item $x | Select-Object -First 1'],
    ['css', '.a:hover { color: red; }'],
    ['html', '<a href="x">&amp;</a><!-- c -->'],
    ['diff', '- a\n+ b'],
  ])('keeps the text of %s', (language, code) => {
    const html = highlightCode(code, language);
    expect(html).toContain('<span class="tdc-');
    expect(textOf(html)).toBe(escape(code));
  });

  it('escapes the code, so it cannot add an element to the page', () => {
    const code = '<img src=x onerror=alert(1)></code></pre><script>alert(1)</script>';
    for (const language of ['html', 'ts', 'json', 'markdown', 'diff', 'my-language', '']) {
      const html = highlightCode(code, language);
      expect(textOf(html), language).toBe(escape(code));
      expect(html, language).not.toMatch(/<(?!\/?span)/);
    }
  });

  it('leaves code plain when there is no language or no grammar for it', () => {
    for (const language of ['', 'text', 'output', 'my-language', 'index']) {
      expect(highlightCode('const a = 1 < 2;', language), language).toBe('const a = 1 &lt; 2;');
    }
  });

  it('does not load a file that the name of a language gives', () => {
    for (const language of [
      '../core',
      './ts',
      '/etc/passwd',
      'dist/ts.mjs',
      'ts.mjs',
      '..',
      'a b',
    ]) {
      expect(highlightCode('const a = 1;', language), language).toBe('const a = 1;');
    }
  });

  it('reads the name of a language in capital letters', () => {
    expect(highlightCode('const a = 1;', 'TS')).toBe(highlightCode('const a = 1;', 'ts'));
  });

  it('writes one form of line breaks, and leaves a very long line plain', () => {
    expect(textOf(highlightCode('let a;\r\nlet b;\r\n', 'ts'))).toBe('let a;\nlet b;\n');
    const data = `let a = "${'x'.repeat(3000)}";`;
    expect(highlightCode(`${data}\nlet b;`, 'ts')).toBe(
      `${escape(data)}\n<span class="tdc-keyword">let</span> <span class="tdc-param">b</span>;`,
    );
  });
});

describe('the theme', () => {
  it('has a color for each role', () => {
    const css = readFileSync(new URL('../../theme/assets/css/theme.css', import.meta.url), 'utf8');
    for (const role of [
      'comment',
      'control',
      'keyword',
      'name',
      'number',
      'param',
      'string',
      'type',
    ]) {
      expect(css, role).toMatch(new RegExp(`\\.tdc-${role}[^{}]*\\{\\s*color: var\\(--ds-code-`));
    }
  });
});

describe('a code block of a document', () => {
  it('has the colors of its language', () => {
    const { html } = renderMarkdown('```json\n{ "a": 1 }\n```\n\n```\n{ "a": 1 }\n```\n');
    expect(html).toContain(
      'data-language="json"><code>{ <span class="tdc-param">&quot;a&quot;</span>: <span class="tdc-number">1</span> }',
    );
    expect(html).toContain('<pre class="tdc-code" tabindex="0"><code>{ &quot;a&quot;: 1 }');
  });
});
