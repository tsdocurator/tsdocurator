# Examples: the logo and the favicon

`readBrandImage` reads an image, so the site can copy it.

## Read the size of an SVG image

<!-- example id="site/brand" runtime="none" -->

The size goes into the HTML, so the header does not move when the image loads. A file that is not an image is refused.

```ts file=main.ts
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { readBrandImage } from '@tsdocurator/site';

const folder = await mkdtemp(join(tmpdir(), 'brand-'));
await writeFile(
  join(folder, 'logo.svg'),
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 32"/>',
);
const { width, height } = readBrandImage(join(folder, 'logo.svg'));
console.log(width, height);
try {
  readBrandImage(join(folder, '.env'));
} catch (error) {
  console.log((error as Error).name);
}
```

```text output
120 32
TypeError
```
