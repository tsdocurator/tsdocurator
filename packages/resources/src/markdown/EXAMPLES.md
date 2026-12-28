# Examples: the Markdown of a document

`renderMarkdown` makes the HTML of a page. The caller decides where each link goes.

## Link a document to the pages of a site

<!-- example id="resources/render-links" runtime="none" -->

`href` changes the address of a link, and `null` makes text from it. `reference` gives the page of a `{@link}` tag. A symbol with no page is in `unresolved`.

```ts file=main.ts
import { renderMarkdown } from '@tsdocurator/resources';

const { html, title, headings, unresolved } = renderMarkdown(
  '# The queue\n\nRead [the guide](GUIDE.md) and {@link Queue}. See {@link Missing}.\n',
  {
    href: (address) => address.replace(/\.md$/, '.html'),
    reference: (target) => (target === 'Queue' ? 'api/Queue.html' : undefined),
  },
);
console.log(html.trim());
console.log(title, headings, unresolved);
```

```text output
<h1 id="the-queue">The queue</h1>
<p>Read <a href="GUIDE.html">the guide</a> and <a href="api/Queue.html"><bdi>Queue</bdi></a>. See <span class="tdc-unlinked"><bdi>Missing</bdi></span>.</p>
The queue [ { level: 1, id: 'the-queue', text: 'The queue' } ] [ 'Missing' ]
```

## Find the links of a document

<!-- example id="resources/links" runtime="none" -->

`markdownLinks` renders nothing, so it is the fast way to check the links.

```ts file=main.ts
import { markdownLinks } from '@tsdocurator/resources';

const { links } = markdownLinks('# Start\n\n[Guide](GUIDE.md)\n\n![Logo](logo.svg)\n');
for (const { kind, href, line } of links) console.log(kind, href, line);
```

```text output
link GUIDE.md 3
image logo.svg 5
```
