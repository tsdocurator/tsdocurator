# Examples: the comment tree

A doc comment becomes a tree of nodes. The tree keeps the place of each node in the source.

## Read the links of a comment

<!-- example id="core/comment-tree" runtime="any" -->

An inline tag is a node in the text. Its `range` is an offset in the source, so a tool can show the problem at the correct place.

```ts file=main.ts
import { parseDocComment, type TInlineNode } from '@tsdocurator/core/doctree';

const source = `/**
 * Adds a job. See {@link Queue#size} and {@linkcode Worker the worker}.
 * @returns The new size of the {@link Queue}.
 */`;
const { comment } = parseDocComment(source);

function printLinks(nodes: readonly TInlineNode[], place: string): void {
  for (const node of nodes) {
    if (node.kind === 'inlineTag') {
      console.log(place, node.name, JSON.stringify(source.slice(node.range.start, node.range.end)));
    }
  }
}

printLinks(comment.body, 'body');
for (const block of comment.blocks) printLinks(block.content, `@${block.name}`);
```

```text output
body link "{@link Queue#size}"
body linkcode "{@linkcode Worker the worker}"
@returns link "{@link Queue}"
```
