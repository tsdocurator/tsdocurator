# Examples: the environments

An environment is a `package.json` with the packages that the examples of a site use. Its hash is its name.

## Give an environment its name

<!-- example id="runner-protocol/environment" runtime="none" -->

The hash depends on each character. `manifestText` takes away the differences that an editor or Git makes: the byte order mark and the line ends of Windows.

```ts file=main.ts
import { environmentHash, manifestText } from '@tsdocurator/runner-protocol';

const saved = '{\n  "dependencies": { "left-pad": "1.3.0" }\n}\n';
const onWindows = `\uFEFF${saved.replaceAll('\n', '\r\n')}`;

console.log(environmentHash(saved) === environmentHash(onWindows));
console.log(environmentHash(saved) === environmentHash(manifestText(onWindows)));
console.log(environmentHash(saved).slice(0, 15));
```

```text output
false
true
sha256-5a13bae0
```
