# Examples: the check of a message

The JSON Schema of the package checks each message, so a server and a client find a mistake early.

## Check the parameters of a request

<!-- example id="runner-protocol/validate" runtime="none" -->

`PARAMS_DEFINITION` gives the definition for each method. An empty list means that the value is correct.

```ts file=main.ts
import { PARAMS_DEFINITION, schemaProblems } from '@tsdocurator/runner-protocol';

const definition = PARAMS_DEFINITION['run/start'] ?? '';
const files = [{ name: 'main.ts', code: 'console.log(1);' }];

console.log(schemaProblems(definition, { runtime: 'node', files, entry: 'main.ts' }));
console.log(schemaProblems(definition, { runtime: 7, files }));
```

```text output
[]
[ "must have required property 'entry'.", '/runtime must be string.' ]
```
