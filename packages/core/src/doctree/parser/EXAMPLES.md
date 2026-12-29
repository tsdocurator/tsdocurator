# Examples: the parser of doc comments

`parseDocComment` reads one comment. It does not throw. It returns the problems beside the tree.

## Read the tags of a comment

<!-- example id="core/comment-parse" runtime="any" -->

The parser reads the Javadoc, JSDoc and TSDoc forms, so the hyphen after a parameter name can be there or not.

```ts file=main.ts
import { parseDocComment, printInline } from '@tsdocurator/core/doctree';

const { comment } = parseDocComment(`/**
 * Moves a job to another queue.
 * @param {string} id The id of the job.
 * @param [front=false] - Put the job at the front.
 * @throws {RangeError} When no job has the id.
 */`);

console.log(printInline(comment.body));
for (const { name, parameter, content } of comment.blocks) {
  console.log(name, parameter?.name ?? '-', '|', printInline(content));
}
```

```text output
Moves a job to another queue.
param id | The id of the job.
param front | Put the job at the front.
throws - | When no job has the id.
```

## Show the problems of a comment

<!-- example id="core/comment-problems" runtime="any" -->

A problem has a code, a message and a place. The tree has all that the parser understood.

```ts file=main.ts
import { parseDocComment } from '@tsdocurator/core/doctree';

const { comment, diagnostics } = parseDocComment(`/**
 * Adds a job. See {@link Queue.
 * @retuns The new size.
 */`);
for (const { severity, code, message } of diagnostics) console.log(severity, code, '|', message);
console.log('blocks:', comment.blocks.length);
```

```text output
error unclosed-inline-tag | The inline tag has no closing "}". The parser reads it as text.
warning unknown-tag | The tag "@retuns" is not known. Define it in tsdoc.json or in a tag plugin.
blocks: 1
```
