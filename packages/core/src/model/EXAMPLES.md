# Examples: the types of the model

The model has only types. A tool imports them with `import type`, so it gets no run-time code.

## Print a type with the links in it

<!-- example id="core/model-type" runtime="any" -->

A type keeps the text of the author. Each name in it that is a symbol has an entry in `references`.

```ts file=main.ts
import type { ITypeText } from '@tsdocurator/core/model';

/** Puts brackets around each name that has a page. */
function withLinks({ text, references = [] }: ITypeText): string {
  return references.reduceRight(
    (done, { start, end }) =>
      `${done.slice(0, start)}[${done.slice(start, end)}]${done.slice(end)}`,
    text,
  );
}

console.log(
  withLinks({
    text: 'Map<string, Job>',
    written: true,
    references: [{ start: 12, end: 15, target: 'src/job.ts:Job' }],
  }),
);
```

```text output
Map<string, [Job]>
```
