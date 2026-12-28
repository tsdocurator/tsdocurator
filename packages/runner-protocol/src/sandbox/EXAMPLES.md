# Examples: the sandbox page

The page that runs `web` examples on an address of its own, apart from the docs.

## Put the page on your own server

<!-- example id="runner-protocol/sandbox" runtime="none" -->

The page needs an address that has no other use, because an example can read all the storage of its address. The page must know this address, so give it to the function.

```ts file=main.ts
import { sandboxPage, sandboxScripts } from '@tsdocurator/runner-protocol';

const page = sandboxPage('https://sandbox.example.com/any/path');
console.log(/data-origin="[^"]*"/.exec(page)?.[0]);
console.log([...sandboxScripts().keys()]);

try {
  sandboxPage('ftp://example.com');
} catch (error) {
  console.log((error as Error).message);
}
```

```text output
data-origin="https://sandbox.example.com"
[ 'console-format.js', 'playground-frame.js' ]
"ftp://example.com" is not a web address, such as https://sandbox.example.com/.
```
