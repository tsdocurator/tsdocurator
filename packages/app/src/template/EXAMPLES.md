# Examples: the templates

The package has one template for each framework.

## Offer the frameworks to a user

<!-- example id="app/frameworks" runtime="none" -->

`FRAMEWORKS` has the names that `createApp` accepts, so a prompt or a check does not need its own list.

```ts file=main.ts
import { FRAMEWORKS, type TFramework } from '@tsdocurator/app';

const isFramework = (name: string): name is TFramework => FRAMEWORKS.some((each) => each === name);

console.log(FRAMEWORKS.join(', '));
console.log(isFramework('vue'), isFramework('jquery'));
```

```text output
vanilla, vue, react, svelte, astro, angular
true false
```
