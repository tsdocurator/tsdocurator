/**
 * @fileoverview
 * @summary Tests of the news feed: the three formats, the safety rules, and loading from a file or a server.
 * @author MathAid
 */

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { parseNews } from '../assets/js/news.js';
import { loadNews, serveSite } from '../src/index.ts';

/**
 * @summary The feed of the deck, in Markdown with front matter.
 * @type {string}
 */
const MARKDOWN = `---
title: Core 4.2 brings a ring buffer and faster heaps
date: 2026-09-28
label: Release
url: https://example.com/core-4-2
---
A **ring** buffer, and [faster](https://example.com) heaps.

The second paragraph is not in the summary.
---
title: The legacy fetch adapter leaves in 5.0
date: 2026-09-02
label: Deprecation
---
---
title: Running the playground on Deno and Bun
date: 2026-09-19
label: Guide
---
`;

describe('parseNews', () => {
  it('reads Markdown with front matter, newest first', () => {
    const items = parseNews(MARKDOWN, 'text/markdown');
    expect(items.map((item) => item.date)).toEqual(['2026-09-28', '2026-09-19', '2026-09-02']);
    expect(items[0]).toEqual({
      title: 'Core 4.2 brings a ring buffer and faster heaps',
      date: '2026-09-28',
      label: 'Release',
      url: 'https://example.com/core-4-2',
      summary: 'A ring buffer, and faster heaps.',
    });
  });

  it('reads JSON, as an object with items or as an array', () => {
    const item = { title: 'Core 4.2', date: '2026-09-28', label: 'Release' };
    expect(parseNews(JSON.stringify({ items: [item] }))).toEqual([item]);
    expect(parseNews(JSON.stringify([item]), 'application/json')).toEqual([item]);
  });

  it('reads HTML articles as plain text, with no markup and no script', () => {
    const html =
      '<article data-date="2026-09-19" data-label="Guide"><h3><a href="/guides/deno">Running &amp; <b>Deno</b></a></h3><p>Fast <script>alert(1)</script>runs.</p></article>';
    expect(parseNews(html)).toEqual([
      {
        title: 'Running & Deno',
        date: '2026-09-19',
        label: 'Guide',
        url: '/guides/deno',
        summary: 'Fast runs.',
      },
    ]);
  });

  it('drops unsafe links and entries with no title or no valid date', () => {
    const items = parseNews(
      JSON.stringify([
        { title: 'Script', date: '2026-01-02', url: 'javascript:alert(1)' },
        { title: 'Hidden scheme', date: '2026-01-03', url: 'java\tscript:alert(1)' },
        { title: 'Data', date: '2026-01-04', url: 'data:text/html,x' },
        { title: '', date: '2026-01-05' },
        { title: 'No date' },
        { title: 'Bad date', date: 'yesterday' },
      ]),
    );
    expect(items).toEqual([
      { title: 'Data', date: '2026-01-04' },
      { title: 'Hidden scheme', date: '2026-01-03' },
      { title: 'Script', date: '2026-01-02' },
    ]);
  });

  it('returns no entries for a feed it cannot read', () => {
    expect(parseNews('{ not json')).toEqual([]);
    expect(parseNews('')).toEqual([]);
  });
});

describe('loadNews', () => {
  /**
   * @summary A temporary folder with feed files.
   * @type {string}
   */
  let dir: string;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'tsdocurator-news-'));
    writeFileSync(join(dir, 'news.md'), MARKDOWN);
  });

  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('loads a file by its extension', async () => {
    const news = await loadNews(join(dir, 'news.md'));
    expect(news.items).toHaveLength(3);
    expect(news.warning).toBeUndefined();
  });

  it('loads a feed from a server', async () => {
    const server = await serveSite(dir, { port: 0 });
    try {
      const news = await loadNews(`${server.url}news.md`);
      expect(news.items[0]?.label).toBe('Release');
    } finally {
      await server.close();
    }
  });

  it('warns and returns no entries when the feed is not there', async () => {
    const server = await serveSite(dir, { port: 0 });
    try {
      const missing = await loadNews(`${server.url}missing.json`);
      expect(missing.items).toEqual([]);
      expect(missing.warning).toContain('answered 404');
    } finally {
      await server.close();
    }
    const file = await loadNews(join(dir, 'missing.md'));
    expect(file.warning).toContain('cannot be read');
  });
});
