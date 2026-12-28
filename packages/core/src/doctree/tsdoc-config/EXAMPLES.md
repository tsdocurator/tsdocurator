# Examples: the tags of a tsdoc.json file

The content of a `tsdoc.json` file, and the tags of plugins, become one registry.

## Read the tags of a tsdoc.json file

<!-- example id="core/tsdoc-config" runtime="any" -->

The function reads the content and not the file, so it also works in a browser. A problem is a message, and the other tags still work.

```ts file=main.ts
import { createTagRegistry, readTsdocConfig } from '@tsdocurator/core/doctree';

const tsdoc = readTsdocConfig({
  tagDefinitions: [
    { tagName: '@route', syntaxKind: 'block' },
    { tagName: 'no-at-sign', syntaxKind: 'block' },
  ],
});
console.log(tsdoc.definitions.map((tag) => tag.name));
console.log(tsdoc.problems);

const registry = createTagRegistry({ tsdoc });
console.log(registry.get('route')?.syntax, registry.get('param')?.syntax);
```

```text output
[ 'route' ]
[
  'A tag in The tsdoc.json file has no valid "tagName", such as "@route".'
]
text parameter
```
