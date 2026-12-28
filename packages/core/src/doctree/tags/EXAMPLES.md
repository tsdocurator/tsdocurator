# Examples: the tags

A registry has the tags that a parser knows. Each registry starts with the tags of Javadoc, JSDoc and TSDoc.

## Define a tag of your own

<!-- example id="core/tags-define" runtime="any" -->

A tag has a syntax, and one place or two where it can stand. `validateTagDefinition` checks a definition that comes from a file.

```ts file=main.ts
import { parseDocComment, TagRegistry, validateTagDefinition } from '@tsdocurator/core/doctree';

const route = {
  name: 'route',
  syntax: 'text',
  placements: ['block'],
  standards: ['custom'],
} as const;
console.log(validateTagDefinition({ ...route, syntax: 'words' }));

const registry = new TagRegistry();
registry.define(route);
const source = '/** Shows the jobs.\n * @route /jobs */';
console.log('before:', parseDocComment(source).diagnostics.length);
console.log('after:', parseDocComment(source, { registry }).diagnostics.length);
```

```text output
[
  'The syntax "words" is not known. Use one of: modifier, text, parameter, typed-text, type-parameter, typedef, reference, example, value, code.'
]
before: 1
after: 0
```

## Find the main name of an alias

<!-- example id="core/tags-alias" runtime="any" -->

An alias names its main tag in `canonical`. The table is frozen.

```ts file=main.ts
import { STANDARD_TAGS } from '@tsdocurator/core/doctree';

for (const { name, canonical } of STANDARD_TAGS) {
  if (canonical === 'throws' || canonical === 'returns') console.log(`@${name} is @${canonical}`);
}
console.log(Object.isFrozen(STANDARD_TAGS));
```

```text output
@return is @returns
@throw is @throws
@exception is @throws
true
```
