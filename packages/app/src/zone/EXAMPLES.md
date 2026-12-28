# Examples: the generated zone

A build writes two folders of a framework project, and no other file.

## Stop when somebody changed a generated file

<!-- example id="app/check-zone" runtime="none" -->

`writeZone` calls `checkZone` first. A program can call it before a long build, so the user sees the problem at the start.

```ts file=main.ts
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkZone, CODE_FOLDER, EditedZoneError } from '@tsdocurator/app';

const app = mkdtempSync(join(tmpdir(), 'app-example-'));
checkZone(app);
console.log('A new project is correct.');

mkdirSync(join(app, CODE_FOLDER), { recursive: true });
writeFileSync(join(app, CODE_FOLDER, 'client.js'), '// My change\n');
try {
  checkZone(app);
} catch (error) {
  console.log(error instanceof EditedZoneError && error.files);
}

rmSync(app, { recursive: true });
```

```text output
A new project is correct.
[ 'src/tsdocurator/generated/client.js' ]
```
