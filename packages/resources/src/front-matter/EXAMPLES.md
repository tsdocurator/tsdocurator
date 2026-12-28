# Examples: the front matter

The front matter is YAML at the start of a Markdown file.

## Read the title and the type of a document

<!-- example id="resources/front-matter" runtime="none" -->

`bodyLine` is the line of the file in which the body starts, so a message can name the correct line. A mistake in the YAML gives `problem`, and the body stays.

```ts file=main.ts
import { splitFrontMatter } from '@tsdocurator/resources';

const { meta, body, bodyLine } = splitFrontMatter(
  '---\ntitle: The queue\ntype: guide\n---\n# Text\n',
);
console.log(meta, JSON.stringify(body), bodyLine);

const broken = splitFrontMatter('---\n- one\n- two\n---\nText\n');
console.log(broken.problem, JSON.stringify(broken.body));
```

```text output
{ title: 'The queue', type: 'guide' } "# Text\n" 5
The front matter is not a map of names to values. "Text\n"
```
