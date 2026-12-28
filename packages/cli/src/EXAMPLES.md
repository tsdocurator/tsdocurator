# Examples: `@tsdocurator/cli`, the commands in a script

The commands of `tsdocurator` are also functions, so a script or a test can call them.

## Keep the output of a command

<!-- example id="cli/output" runtime="none" -->

A stream is an object with a `write` function. The problems and the progress go to `stderr`, so `stdout` has only the result.

```ts file=main.ts
import { run, type IOutput } from '@tsdocurator/cli';

const text = { stdout: '', stderr: '' };
const output: IOutput = {
  stdout: { write: (part) => (text.stdout += part) },
  stderr: { write: (part) => (text.stderr += part) },
};
const code = await run(['documents'], output);
console.log('exit code:', code);
console.log('stdout:', JSON.stringify(text.stdout));
console.log('stderr:', text.stderr.split('\n')[0]);
```

```text output
exit code: 2
stdout: ""
stderr: Unknown command "documents".
```
