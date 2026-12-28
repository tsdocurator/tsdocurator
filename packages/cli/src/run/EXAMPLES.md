# Examples: the commands

`run` runs one command, and returns its exit code. It never ends the process.

## Check the comments of a package

<!-- example id="cli/run-lint" runtime="none" -->

The exit code is 1 for an error. With `--strict` it is also 1 for a warning.

```ts file=main.ts
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { run } from '@tsdocurator/cli';

const root = mkdtempSync(join(tmpdir(), 'shop-'));
const write = (name: string, text: string) => writeFileSync(join(root, name), text);
write('package.json', '{ "name": "shop", "exports": "./index.ts" }');
write('tsconfig.json', '{ "compilerOptions": { "types": [] }, "files": ["index.ts"] }');
write(
  'index.ts',
  '/** Doubles a price.\n * @param prise The price. */\nexport const double = (price: number) => price * 2;\n',
);

const code = await run(['lint', root, '--typescript', 'typescript', '--workers', '0', '--strict'], {
  stdout: process.stdout,
  stderr: process.stdout,
});
console.log('exit code:', code);
rmSync(root, { recursive: true });
```

```text output
index.ts:3:14 warning unknown-param "double" documents the parameter "prise", which the signature does not have.
index.ts:3:14 warning missing-param "double" documents some parameters, but not "price".
0 errors, 2 warnings, 0 suggestions.
exit code: 1
```
