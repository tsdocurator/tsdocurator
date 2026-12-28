# Examples: the config

The config is a file in the root of the workspace. It can be TypeScript, JavaScript, JSON or YAML.

## Check a config

<!-- example id="cli/config-problems" runtime="none" -->

Each problem has the place of the value in the config.

```ts file=main.ts
import { configProblems, defineConfig } from '@tsdocurator/cli';

const config = defineConfig({ title: 'Shop', locales: { targets: ['de'] } });
console.log(configProblems(config));
console.log(configProblems({ titel: 'Shop', workers: 'two' }));
```

```text output
[]
[
  '/: must NOT have additional properties "titel"',
  '/workers: must be number'
]
```

## Load the config of a workspace

<!-- example id="cli/config-load" runtime="none" -->

`loadConfig` takes the first config file that it finds. A path in the config is relative to the folder of the file.

```ts file=main.ts
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import { ConfigError, configPath, loadConfig } from '@tsdocurator/cli';

const root = mkdtempSync(join(tmpdir(), 'shop-'));
const file = join(root, 'tsdocurator.config.yaml');
writeFileSync(file, 'title: Shop\nout: site\n');

const loaded = await loadConfig(root);
console.log(loaded.config, configPath(loaded, 'site') === join(root, 'site'));

writeFileSync(file, 'title: [Shop]\n');
try {
  await loadConfig(root);
} catch (error) {
  if (error instanceof ConfigError) console.log(basename(error.file), error.problems);
}
rmSync(root, { recursive: true });
```

```text output
{ title: 'Shop', out: 'site' } true
tsdocurator.config.yaml [ '/title: must be string' ]
```
