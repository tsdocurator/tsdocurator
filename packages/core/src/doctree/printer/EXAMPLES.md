# Examples: the printer of doc comments

The printer makes text from a tree. The text gives the same tree again.

## Write a comment in one style

<!-- example id="core/comment-print" runtime="any" -->

Each tag starts on its own line, with one space between its parts. `indent` is the white space before each line after the first, for a comment in a class.

```ts file=main.ts
import { parseDocComment, printDocComment } from '@tsdocurator/core/doctree';

const { comment } = parseDocComment(
  '/** Adds a job.\n@param job   The job.\n   @returns   Nothing. */',
);
console.log(printDocComment(comment));
console.log(`class Queue {\n  ${printDocComment(comment, { indent: '  ' })}\n}`);
```

```text output
/**
 * Adds a job.
 *
 * @param job The job.
 * @returns Nothing.
 */
class Queue {
  /**
   * Adds a job.
   *
   * @param job The job.
   * @returns Nothing.
   */
}
```
