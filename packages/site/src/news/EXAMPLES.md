# Examples: the news

A site can show the news of a project from a JSON, an HTML or a Markdown file.

## Read the news from a Markdown file

<!-- example id="site/news" runtime="none" -->

Each entry starts with a title and a date between two `---` lines. A file that cannot be read gives a warning and no error, so the build continues.

```ts file=main.ts
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { loadNews } from '@tsdocurator/site';

const folder = await mkdtemp(join(tmpdir(), 'news-'));
const text = `---
title: Version 1.0
date: 2026-12-28
url: https://example.com/1.0
---
The first release.
`;
await writeFile(join(folder, 'news.md'), text);
const { items } = await loadNews(join(folder, 'news.md'));
for (const { title, url, date, summary } of items) console.log(date, title, url, summary);
const missing = await loadNews(join(folder, 'nothing.md'));
console.log(missing.items.length, missing.warning !== undefined);
```

```text output
2026-12-28 Version 1.0 https://example.com/1.0 The first release.
0 true
```
