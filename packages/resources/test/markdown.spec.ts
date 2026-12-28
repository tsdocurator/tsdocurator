/**
 * @fileoverview
 * @summary Tests of the Markdown of resources: front matter, heading ids, links, `{@link}` tags and the markup of the site.
 * @author MathAid
 */

import { describe, expect, it } from 'vitest';

import {
  htmlLinks,
  markdownLinks,
  renderHtml,
  renderMarkdown,
  slugify,
  splitFrontMatter,
} from '../src/index.ts';

describe('splitFrontMatter', () => {
  it('reads YAML front matter, dates as ISO days, and where the body starts', () => {
    const front = splitFrontMatter(
      '\uFEFF---\r\ntitle: Start\r\ndate: 2026-10-01\r\ntags: [a, b]\r\n---\r\n# Start\r\n',
    );
    expect(front.meta).toEqual({ title: 'Start', date: '2026-10-01', tags: ['a', 'b'] });
    expect(front.body).toBe('# Start\n');
    expect(front.bodyLine).toBe(6);
    expect(front.problem).toBeUndefined();
  });

  it('keeps a file with no front matter as it is', () => {
    expect(splitFrontMatter('# Start\n---\n')).toEqual({
      meta: {},
      body: '# Start\n---\n',
      bodyLine: 1,
    });
  });

  it('reports front matter that is not valid YAML or not a map', () => {
    expect(splitFrontMatter('---\na: [\n---\nText').problem).toBeDefined();
    const list = splitFrontMatter('---\n- a\n---\nText');
    expect(list.meta).toEqual({});
    expect(list.problem).toMatch(/map/);
    expect(list.body).toBe('Text');
  });
});

describe('slugify', () => {
  it('makes the ids of GitHub', () => {
    expect(slugify('2.2 Which Javadoc features to copy')).toBe('22-which-javadoc-features-to-copy');
    expect(slugify('The `Queue` class!')).toBe('the-queue-class');
    expect(slugify('Démarrer ici')).toBe('démarrer-ici');
    expect(slugify('snake_case and-dash')).toBe('snake_case-and-dash');
  });
});

describe('renderMarkdown', () => {
  it('gives headings unique ids, lists them, and can leave out the title', () => {
    const out = renderMarkdown('# Title\n\n## Use\n\n## Use\n\n### `run()`\n', {
      dropTitle: true,
      reservedIds: ['main'],
    });
    expect(out.title).toBe('Title');
    expect(out.html).not.toContain('<h1');
    expect(out.headings).toEqual([
      { level: 2, id: 'use', text: 'Use' },
      { level: 2, id: 'use-1', text: 'Use' },
      { level: 3, id: 'run', text: 'run()' },
    ]);
    expect(renderMarkdown('## Main').headings[0]?.id).toBe('main');
    expect(renderMarkdown('## Main', { reservedIds: ['main'] }).headings[0]?.id).toBe('main-1');
  });

  it('rewrites the addresses of links, images and raw HTML', () => {
    const out = renderMarkdown(
      '[Guide](GUIDE.md#install) ![Logo](logo.png) [Web](https://example.com)\n\n<img src="logo.png" alt="x">\n',
      { href: (href) => (href.startsWith('http') ? undefined : `site/${href}`) },
    );
    expect(out.html).toContain('<a href="site/GUIDE.md#install">Guide</a>');
    expect(out.html).toContain('<img src="site/logo.png" alt="Logo" loading="lazy">');
    expect(out.html).toContain('<a href="https://example.com">Web</a>');
    expect(out.html).toContain('<img src="site/logo.png" alt="x">');
  });

  it('links {@link} tags, keeps their text, and lists the unresolved ones', () => {
    const out = renderMarkdown(
      'See {@link Queue}, {@linkcode Queue#peek | peek}, {@linkplain Stack the stack} and {@link Nope}. `{@link Code}`',
      { reference: (target) => (target === 'Nope' ? undefined : `api/${target}.html`) },
    );
    expect(out.html).toContain('<a href="api/Queue.html"><bdi>Queue</bdi></a>');
    expect(out.html).toContain('<a href="api/Queue#peek.html"><code>peek</code></a>');
    expect(out.html).toContain('<a href="api/Stack.html">the stack</a>');
    expect(out.html).toContain(' and <span class="tdc-unlinked"><bdi>Nope</bdi></span>.');
    expect(out.html).toContain('<code>{@link Code}</code>');
    expect(out.unresolved).toEqual(['Nope']);
  });

  it('writes code and tables with the markup of the site', () => {
    const out = renderMarkdown(
      '```ts file=main.ts\nconst a = 1 < 2;\n```\n\n| A |\n| - |\n| b |\n',
    );
    expect(out.html).toContain(
      '<pre class="tdc-code" tabindex="0" data-language="ts"><code><span class="tdc-keyword">const</span> <span class="tdc-param">a</span> = <span class="tdc-number">1</span> &lt; <span class="tdc-number">2</span>;\n</code></pre>',
    );
    expect(out.html).toContain(
      '<div class="tdc-table-wrap" tabindex="0"><table class="tdc-table">',
    );
  });

  it('turns links and images that the site does not have into text', () => {
    const out = renderMarkdown('[gone](gone.md) and ![Alt *text*](gone.png) and [kept](kept.md)', {
      href: (href) => (href.startsWith('gone') ? null : undefined),
    });
    expect(out.html).toBe(
      '<p><span class="tdc-unlinked">gone</span> and Alt text and <a href="kept.md">kept</a></p>\n',
    );
  });

  it('keeps the HTML of the repository, and escapes it when asked', () => {
    expect(renderMarkdown('<b>bold</b>').html).toContain('<b>bold</b>');
    expect(renderMarkdown('<script>x</script>', { html: false }).html).toContain('&lt;script&gt;');
  });
});

describe('markdownLinks', () => {
  it('takes the title from the alternative text of a logo in the heading', () => {
    const source =
      '# <picture><source media="(prefers-color-scheme: dark)" srcset="dark.svg"><img src="light.svg" alt="Q &amp; A" height="64"></picture>\n\nText.\n';
    expect(markdownLinks(source).title).toBe('Q & A');
    const out = renderMarkdown(source, { dropTitle: true });
    expect(out.title).toBe('Q & A');
    expect(out.html).toBe('<p>Text.</p>\n');
    expect(renderMarkdown('# <img src="light.svg"> Queue\n').title?.trim()).toBe('Queue');
  });

  it('lists the addresses, the references and the title, with their lines', () => {
    const scan = markdownLinks(
      '# The title\n\n[a](a.md)\n\n![b](b.png)\n\n<img src="c.svg">\n\n{@link Queue}\n\n```md\n[no](no.md)\n```\n',
    );
    expect(scan.title).toBe('The title');
    expect(scan.links).toEqual([
      { href: 'a.md', kind: 'link', line: 3 },
      { href: 'b.png', kind: 'image', line: 5 },
      { href: 'c.svg', kind: 'image', line: 7 },
    ]);
    expect(scan.references).toEqual([{ target: 'Queue', line: 9 }]);
  });
});

describe('the HTML of a landing page', () => {
  const html = `<p><img alt="Logo" src="images/logo.svg"></p>
<a class="start" href='GUIDE.md#install'>Start</a> <a href="https://example.com/">Out</a>
<p>{@link Queue the <b>queue</b>} and {@link Nothing}</p>`;

  it('gives its addresses and its symbols, with their lines', () => {
    expect(htmlLinks(html)).toEqual({
      links: [
        { href: 'images/logo.svg', kind: 'image', line: 1 },
        { href: 'GUIDE.md#install', kind: 'link', line: 2 },
        { href: 'https://example.com/', kind: 'link', line: 2 },
      ],
      references: [
        { target: 'Queue', line: 3 },
        { target: 'Nothing', line: 3 },
      ],
    });
  });

  it('changes only the addresses that the site knows, and the tags', () => {
    const page = renderHtml(html, {
      href: (href) => (href.startsWith('GUIDE') ? 'resources/docs/GUIDE.html#install' : undefined),
      reference: (target) => (target === 'Queue' ? 'api/Queue.html' : undefined),
    });
    expect(page).toContain('<img alt="Logo" src="images/logo.svg">');
    expect(page).toContain('class="start" href="resources/docs/GUIDE.html#install"');
    expect(page).toContain('<a href="https://example.com/">Out</a>');
    expect(page).toContain('<a href="api/Queue.html">');
    expect(page).toContain('&lt;b&gt;queue&lt;/b&gt;');
    expect(page).not.toContain('{@link');
    expect(page).not.toMatch(/<a[^>]*>(?:<bdi>)?Nothing/);
  });
});
