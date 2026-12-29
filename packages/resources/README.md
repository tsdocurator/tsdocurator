# @tsdocurator/resources

This package finds the resources and the examples of a workspace, and renders Markdown. A resource is a document that is not a doc comment: a README, or a Markdown file of a resource folder such as `docs/`.

To render your first document, see [Get started](getting-started.md).

## Find the resources

```ts
import { discoverResources } from '@tsdocurator/resources';

const { resources, assets, diagnostics } = discoverResources('/repo', {
  projects: [{ name: '@strata/core', dir: 'packages/core' }],
});
```

Discovery reads the README of the root and of each project, and every Markdown file under the resource folders (default `docs`). Then it follows the local links of each document:

- A link to another Markdown file adds that file.
- A link or an image to another file of the workspace adds an asset, which the site copies.
- A link to source code adds nothing. On the site, it goes to the page of the module.
- The site never copies a file that can hold secrets (`.env`, keys, certificates, `.npmrc`). The link is an error.
- A link to a missing file, or to a file out of the workspace, is a warning.

The title comes from `title` in the front matter, else the first `#` heading, else the file name. The layout comes from `type` in the front matter, else the file name (`CHANGELOG.md` is a changelog), else `document`.

## Color code

```ts
import { highlightCode } from '@tsdocurator/resources';

const html = `<pre><code>${highlightCode('return 1;', 'ts')}</code></pre>`;
// <span class="tdc-control">return</span> <span class="tdc-number">1</span>;
```

`renderMarkdown` does this for each code fence. [Shiki](https://shiki.style) finds the parts, and each part gets the class of its role. The CSS of `@tsdocurator/theme` has a color for each class. Code in a language that Shiki does not have stays plain, and so does code with no language.

## Render Markdown

```ts
import { renderMarkdown } from '@tsdocurator/resources';

const page = renderMarkdown(resource.body, {
  dropTitle: true,
  href: (href) => (href.endsWith('.md') ? href.replace(/\.md$/, '.html') : undefined),
  reference: (target) => `api/${target}.html`,
});
// page.html, page.headings (with GitHub ids), page.title, page.unresolved
```

The renderer is markdown-it with CommonMark, tables and strikethrough. It adds the heading ids of GitHub, `{@link}` tags, and the code and table markup of the site. The function `href` can change a link, keep it, or turn it into text (`null`). The renderer keeps the HTML of the repository (A-09). For text from outside the repository, pass `html: false`.

## Translate a document

A whole-file translation, such as `docs/GUIDE.fr.md`, is in `translations` of its source when `discoverResources` gets `locales: ['fr']`. Give the headings of the source to the renderer, so that both have the same section ids:

```ts
const source = renderMarkdown(resource.body, { dropTitle: true });
const french = renderMarkdown(resource.translations['fr'].body, {
  dropTitle: true,
  sourceHeadings: source.headings,
});
```

For a translation part by part, `documentParts` lists the texts, and the option `translation` puts their translations in place:

```ts
import { documentParts, renderMarkdown } from '@tsdocurator/resources';

const texts = documentParts(resource.body, { dropTitle: true });
const page = renderMarkdown(resource.body, {
  dropTitle: true,
  translation: {
    of: (text) => french.get(text),
    attributes: { lang: 'en', dir: 'ltr' },
    note: 'Non traduit',
  },
});
// page.parts: { translated, untranslated }
```

## Find the examples

```ts
import { discoverExamples } from '@tsdocurator/resources';

const { files, diagnostics } = discoverExamples('/repo', {
  projects: [{ name: '@strata/core', dir: 'packages/core' }],
  skip: ['docs'],
});
// files[0].examples[0]: { id, title, runtime, description, files, output, line }
```

The function reads `EXAMPLES.md` and `*.example.md` in the folder of each project. The format is the format of WebKrnl: a `##` heading for each example, a marker (`<!-- example id="core/views" runtime="any" -->`), code blocks with `file=main.ts`, and a `text output` block. A missing marker, an unknown runtime, a repeated id and an example with no code are warnings. tsdocurator does not run the code.

## Render the Markdown of a doc comment

`renderCommentMarkdown` uses the same renderer with the rules of a comment. Headings go three levels down. Only closed formatting elements stay as HTML, so `Promise<T>` keeps its `<T>`. The caller puts `commentPlaceholder(n)` in the text for each part that is HTML already, such as a resolved `{@link}`.
