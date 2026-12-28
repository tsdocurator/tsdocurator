# Examples: the entry points of a package

The import paths that a user of a package can write, and the source file of each one.

## Find the source file of a built entry point

<!-- example id="workspace/entries" runtime="any" -->

`exports` names the files that the build makes. `rootDir` and `outDir` of the `tsconfig.json` lead back to the source. A path that leads to no source file is a problem, and the others still work.

```ts file=main.ts
import { resolveEntryPoints } from '@tsdocurator/workspace';

const { entries, diagnostics } = resolveEntryPoints(
  '@scope/lib',
  {
    exports: {
      '.': { types: './dist/index.d.ts', import: './dist/index.js' },
      './utils/*': './dist/utils/*.js',
      './legacy': './old/legacy.js',
    },
  },
  ['src/index.ts', 'src/utils/clamp.ts', 'src/utils/range.ts'],
  { rootDir: 'src', outDir: 'dist' },
);

for (const { importPath, file } of entries) console.log(importPath, '->', file);
for (const { code, message } of diagnostics) console.log(code, message.split('. ')[0]);
```

```text output
@scope/lib -> src/index.ts
@scope/lib/utils/clamp -> src/utils/clamp.ts
@scope/lib/utils/range -> src/utils/range.ts
unmapped-entry The entry point "./legacy" maps to no source file
```
