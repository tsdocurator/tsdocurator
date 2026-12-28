# Examples: the visible part of a model

A site shows all the symbols, or only what a user of the packages can import.

## Leave out an internal function

<!-- example id="site/visibility" runtime="none" -->

The value `public` removes a symbol with the `@internal` tag, and each reference to it.

```ts file=main.ts
import { parseDocComment } from '@tsdocurator/core/doctree';
import type { IDocModel, IDocSymbol } from '@tsdocurator/core/model';
import { visibleModel } from '@tsdocurator/site';

const symbol = (name: string, comment: string): IDocSymbol => ({
  id: `@shop/queue:${name}`,
  name,
  kind: 'function',
  modifiers: [],
  decorators: [],
  text: `function ${name}(): void`,
  source: { file: 'src/index.ts', line: 1, column: 1 },
  project: '@shop/queue',
  page: { module: '@shop/queue', name, reason: 'entry' },
  doc: parseDocComment(comment).comment,
  links: [],
});
const symbols = [symbol('add', '/** Adds a job. */'), symbol('sweep', '/** @internal */')];
const model: IDocModel = {
  schemaVersion: '1',
  manager: 'pnpm',
  projects: [],
  symbols: Object.fromEntries(symbols.map((each) => [each.id, each])),
  diagnostics: [],
};
console.log(Object.keys(visibleModel(model, 'all').symbols).join());
console.log(Object.keys(visibleModel(model, 'public').symbols).join());
```

```text output
@shop/queue:add,@shop/queue:sweep
@shop/queue:add
```
