# Get started with @altjsdoc/core

> `altjsdoc` is a placeholder name. The packages are not published yet, so this guide works in a clone of the repository. To make the clone ready, see [Set up the repository](../../howto.md#set-up-the-repository).

In this guide you read a doc comment, find a problem in it, and add a tag of your own.

## Write a script

Save this file as `packages/core/start.ts`. Git ignores it.

```ts file=start.ts
import { parseDocComment, TagRegistry } from '@altjsdoc/core';

const source = `/**
 * Adds a job to the queue. See {@link Queue#size}.
 * @param job - The job to add.
 * @route /jobs
 */`;

const { comment, diagnostics } = parseDocComment(source);
for (const block of comment.blocks) {
  console.log(`@${block.name}`, block.parameter?.name ?? '');
}
for (const { severity, message } of diagnostics) {
  console.log(`${severity}: ${message}`);
}

const registry = new TagRegistry();
registry.define({ name: 'route', syntax: 'text', placements: ['block'], standards: ['custom'] });
console.log('problems with the new tag:', parseDocComment(source, { registry }).diagnostics.length);
```

## Run it

```bash
cd packages/core
node start.ts
```

```text output
@param job
@route
warning: The tag "@route" is not known. Define it in tsdoc.json or in a tag plugin.
problems with the new tag: 0
```

## What happened

- `parseDocComment` reads one comment and returns a tree. The tree has the text before the first tag in `body`, and each block tag in `blocks`.
- The parser does not throw for a bad comment. It gives each problem in `diagnostics`, and the tree still has the rest.
- A `TagRegistry` has the TSDoc and JSDoc tags. A tag that you define is known to every later parse with the same registry.

## Next steps

- To read the tags of a `tsdoc.json` file, or of plugins, use `createTagRegistry`.
- To get the types, the members and the links of real code, use [`@altjsdoc/program`](../program/getting-started.md). It gives the model whose types are in `@altjsdoc/core/model`.
- The [README](README.md) lists the entry points.
