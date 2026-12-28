# Examples: the Markdown of a doc comment

A doc comment has Markdown and inline tags. The parts that are ready as HTML stay as they are.

## Render a comment with a link to a symbol

<!-- example id="resources/comment-parts" runtime="none" -->

The caller makes the HTML of each inline tag, and puts a placeholder in the Markdown. So the Markdown parser cannot change that HTML. An element that is not for formatting becomes text.

```ts file=main.ts
import { commentPlaceholder, renderCommentMarkdown } from '@tsdocurator/resources';

const parts = ['<a href="Queue.html">Queue</a>'];
const source = `Adds a value to **the end** of a ${commentPlaceholder(0)}.\n\n<script>x</script>`;
console.log(renderCommentMarkdown(source, { parts }));
```

```text output
<p>Adds a value to <strong>the end</strong> of a <a href="Queue.html">Queue</a>.</p><p>&lt;script&gt;x&lt;/script&gt;</p>
```

## The plain text for a search index

<!-- example id="resources/comment-text" runtime="none" -->

The function gives the first paragraph with no Markdown. A placeholder becomes the plain text of its part.

```ts file=main.ts
import { commentMarkdownText, commentPlaceholder } from '@tsdocurator/resources';

const source = `Returns a \`Promise<T>\` of the *first* ${commentPlaceholder(0)}.\n\nMore text.`;
console.log(commentMarkdownText(source, ['Job']));
```

```text output
Returns a Promise<T> of the first Job.
```
