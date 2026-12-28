# Examples: the types of the linked model

The types of the file that `tsdocurator json` writes.

## Count the problems of a model

<!-- example id="core/model-linked" runtime="any" -->

A program that reads the file needs only a part of the model. `Pick` says which part.

```ts file=main.ts
import type { IDocModel } from '@tsdocurator/core/model';

/** Counts the problems of each severity. */
function count({ diagnostics }: Pick<IDocModel, 'diagnostics'>): Record<string, number> {
  const total: Record<string, number> = {};
  for (const { severity } of diagnostics) total[severity] = (total[severity] ?? 0) + 1;
  return total;
}

const model: Pick<IDocModel, 'diagnostics'> = JSON.parse(`{ "diagnostics": [
  { "source": "link", "code": "unresolved-link", "severity": "warning", "message": "No Worker." },
  { "source": "lint", "code": "missing-doc", "severity": "warning", "message": "No comment." }
] }`);
console.log(count(model));
```

```text output
{ warning: 2 }
```
