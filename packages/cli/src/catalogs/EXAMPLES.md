# Examples: the translation catalogs

A catalog is a JSON file with the translations of one locale.

## Write a catalog and read it again

<!-- example id="cli/catalogs" runtime="none" -->

A target locale with no catalog gives a warning, and the build continues.

```ts file=main.ts
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

import { readCatalogs, writeCatalog } from '@tsdocurator/cli';

const dir = mkdtempSync(join(tmpdir(), 'shop-'));
const loaded = { dir, config: { locales: { targets: ['de', 'fr'] } } };
const file = writeCatalog(loaded, { locale: 'de', entries: {} });
console.log(relative(dir, file).replace('\\', '/'));

const { catalogs, warnings } = readCatalogs(loaded);
console.log(Object.keys(catalogs), warnings.length);
console.log(warnings[0]?.split(' (')[0]);
rmSync(dir, { recursive: true });
```

```text output
i18n/de.json
[ 'de' ] 1
The locale fr has no catalog
```
