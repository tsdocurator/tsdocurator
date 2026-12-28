# Examples: the upgrade of a framework project

A newer tsdocurator can have a newer template. `upgradeApp` brings the change, and keeps your changes.

## Keep the change of the user

<!-- example id="app/upgrade" runtime="none" -->

The record of the project has the first copy of each file. This example changes the record, so it looks like the project of an older template. The user changed the same file at another place, so the result has both changes.

```ts file=main.ts
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp, hasNewTemplate, upgradeApp } from '@tsdocurator/app';

const root = mkdtempSync(join(tmpdir(), 'app-example-'));
const app = join(root, 'docs-app');
createApp({ app, root, framework: 'vue', title: 'Queues' });
console.log('new template:', hasNewTemplate(app));

const recordFile = join(app, '.tsdocurator/app.json');
const record = JSON.parse(readFileSync(recordFile, 'utf8'));
const old = `${record.files['README.md']}\nA line of the old template.\n`;
record.files['README.md'] = old;
writeFileSync(recordFile, JSON.stringify(record));
writeFileSync(join(app, 'README.md'), `The line of the user.\n${old}`);

console.log('new template:', hasNewTemplate(app));
for (const { path, state } of upgradeApp(app)) console.log(path, state);
const text = readFileSync(join(app, 'README.md'), 'utf8');
console.log(text.startsWith('The line of the user.'), text.includes('old template'));

rmSync(root, { recursive: true });
```

```text output
new template: false
new template: true
README.md merged
true false
```

## A project with no record

<!-- example id="app/no-record" runtime="none" -->

Without the record, nobody can say which lines are from the user. So the function throws an `AppRecordError` and writes nothing.

```ts file=main.ts
import { AppRecordError, hasNewTemplate, upgradeApp } from '@tsdocurator/app';

console.log('new template:', hasNewTemplate('src'));
try {
  upgradeApp('src');
} catch (error) {
  if (!(error instanceof AppRecordError)) throw error;
  console.log(error.name, (error.cause as NodeJS.ErrnoException).code);
}
```

```text output
new template: false
AppRecordError ENOENT
```
