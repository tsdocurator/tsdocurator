# Examples: the icons of the theme

The icon files of a site, and the map that gives each name its file.

## Replace one icon with your own file

<!-- example id="theme/icon-override" runtime="none" -->

The other names keep the default set. `defaultNames` lists them, and the build shows a notice while this list is not empty.

```ts file=main.ts
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { buildIcons } from '@tsdocurator/theme';

const folder = mkdtempSync(join(tmpdir(), 'icons-'));
const file = join(folder, 'class.svg');
writeFileSync(file, '<svg viewBox="0 0 16 16"><path d="M2 2h12v12H2z"/></svg>');

const icons = buildIcons({ iconOverrides: { class: file } });
console.log(icons.map['class']);
console.log(icons.map['interface']);
console.log('class uses the default set:', icons.defaultNames.includes('class'));

rmSync(folder, { recursive: true });
```

```text output
{ file: 'class.svg', source: 'project' }
{
  file: 'interface.svg',
  source: '@jetbrains/icons',
  icon: 'connected'
}
class uses the default set: false
```

## Find out why an icon is refused

<!-- example id="theme/icon-error" runtime="none" -->

Each problem is an `IconError`. Its `code` says which problem it is, so a program does not need to read the message.

```ts file=main.ts
import { buildIcons, IconError } from '@tsdocurator/theme';

for (const iconOverrides of [{ klass: 'class.svg' }, { class: 'package.json' }]) {
  try {
    buildIcons({ iconOverrides });
  } catch (error) {
    if (!(error instanceof IconError)) throw error;
    console.log(error.code, error.icon);
  }
}
```

```text output
unknown-icon klass
not-svg class
```
