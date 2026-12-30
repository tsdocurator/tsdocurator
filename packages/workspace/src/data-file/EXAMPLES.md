# Examples: the code files that are only data

Small functions that find a script or a template in each form of a package.

## Read a template in each form

<!-- example id="workspace/data-file" runtime="none" -->

The package on JSR has its templates with one more ending. The name for the output has only its own ending. A text file keeps its name.

```ts file=main.ts
import { dataFileName, dataFilePath } from '@tsdocurator/workspace';

for (const name of ['src/main.ts.txt', 'src/main.ts', 'robots.txt']) {
  console.log(dataFileName(name));
}
console.log(dataFilePath('not-there.js'));
```

```text output
src/main.ts
src/main.ts
robots.txt
not-there.js
```
