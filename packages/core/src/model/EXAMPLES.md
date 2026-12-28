# Examples: the model

The model has types, and one frozen list for each kind of value. A tool imports the types with `import type`, so it gets no run-time code.

## Count the symbols of each kind

<!-- example id="core/model-kinds" runtime="any" -->

A list has a name for each value. A spelling mistake in a name is a compile error.

```ts file=main.ts
import { SYMBOL_KIND, type TSymbolKind } from '@tsdocurator/core/model';

const kinds: readonly TSymbolKind[] = ['class', 'function', 'class', 'type-alias'];

const count = (kind: TSymbolKind): number => kinds.filter((each) => each === kind).length;

console.log(`Classes: ${count(SYMBOL_KIND.CLASS)}`);
console.log(`Type aliases: ${count(SYMBOL_KIND.TYPE_ALIAS)}`);
console.log(`All the kinds: ${Object.keys(SYMBOL_KIND).length}`);
```

```text output
Classes: 2
Type aliases: 1
All the kinds: 24
```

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
