# Examples: the lines of a comment

`stripComment` removes the frame of a comment, and remembers where each character comes from.

## Find the place of a word in the source

<!-- example id="core/comment-lines" runtime="any" -->

The text has no `/**`, no `*` at the start of a line and no `*/`. `toSource` gives the offset in the source for an offset in the text.

```ts file=main.ts
import { stripComment } from '@tsdocurator/core/doctree';

const source = '/**\n * Adds a job.\n * @since 2.0\n */';
const stripped = stripComment(source);
if (stripped !== undefined) {
  console.log(JSON.stringify(stripped.text));
  const start = stripped.toSource(stripped.text.indexOf('@since'));
  console.log(start, source.slice(start, start + 6));
}
console.log(stripComment('// This is not a doc comment.'));
```

```text output
"\nAdds a job.\n@since 2.0\n"
22 @since
undefined
```
