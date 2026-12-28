# Examples: the doctor

`runDoctor` says if tsdocurator can read a project, and what to change when it cannot.

## Check the projects before a build

<!-- example id="program/doctor" runtime="none" -->

Each project has one finding. A project that is ready has the code `ok`.

```ts file=main.ts
import { runDoctor } from '@tsdocurator/program';

const fixtures = '../../fixtures/npm-workspaces/packages';
const findings = runDoctor([
  { config: `${fixtures}/a/tsconfig.json`, typescriptFrom: '.' },
  { config: `${fixtures}/b/tsconfig.json`, typescriptFrom: '.', typescript: 'not-installed' },
]);
for (const { code, severity, message } of findings) {
  console.log(severity, code, '|', message.split('. ')[0]);
}
```

```text output
ok ok | Ready: TypeScript 6.0.3, 1 source files.
error no-typescript | No TypeScript "not-installed" resolves from .
```
