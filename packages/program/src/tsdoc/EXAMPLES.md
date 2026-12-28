# Examples: the tags of a project

A `tsdoc.json` file gives the names of the tags that a project adds.

## Use the tags of a tsdoc.json file

<!-- example id="program/tsdoc" runtime="none" -->

The file can be in the folder of the project, or in a folder above it up to `root`. A problem in the file is a message and not an error, so the docs still build.

```ts file=main.ts
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { findTsdocFile, loadTypeScript, readProjectTags } from '@tsdocurator/program';

const folder = mkdtempSync(join(tmpdir(), 'tags-'));
const tagDefinitions = [{ tagName: '@ticket', syntaxKind: 'block' }];
writeFileSync(join(folder, 'tsdoc.json'), JSON.stringify({ tagDefinitions }));

const { ts } = loadTypeScript({ from: '.' });
const { registry, problems } = readProjectTags(ts, folder);
console.log('found:', findTsdocFile(folder) !== undefined);
console.log(registry.get('ticket')?.syntax, problems);

writeFileSync(join(folder, 'tsdoc.json'), '{ "extends": ["./missing.json"] }');
console.log(readProjectTags(ts, folder).problems.length, 'problem');

rmSync(folder, { recursive: true });
```

```text output
found: true
text []
1 problem
```
