# Examples: the output folder

`writeSite` puts the files of a site into a folder.

## Write a site two times

<!-- example id="site/write" runtime="none" -->

The second write removes the page that the version no longer has. A folder with files of another program is not touched.

```ts file=main.ts
import { mkdir, mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { OutputFolderError, writeSite } from '@tsdocurator/site';

const folder = await mkdtemp(join(tmpdir(), 'write-'));
const out = join(folder, 'docs');
writeSite(
  new Map([
    ['1.0.0/a.html', 'a'],
    ['1.0.0/b.html', 'b'],
  ]),
  out,
);
writeSite(new Map([['1.0.0/a.html', 'a2']]), out, { replace: ['1.0.0'] });
console.log(await readdir(join(out, '1.0.0')));

await mkdir(join(folder, 'mine'));
await writeFile(join(folder, 'mine', 'notes.txt'), 'My notes.');
try {
  writeSite(new Map(), join(folder, 'mine'));
} catch (error) {
  if (error instanceof OutputFolderError) console.log(error.name, error.code);
}
```

```text output
[ 'a.html' ]
OutputFolderError foreign-files
```
