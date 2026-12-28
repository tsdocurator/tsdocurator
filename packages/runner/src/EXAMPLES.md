# Examples: `@tsdocurator/runner`, the errors of the runner

The server does not start when it cannot make the programs safe.

## Say what is missing

<!-- example id="runner/node-missing" runtime="none" -->

The runner needs a Node.js that obeys `--permission`, also when Bun or Deno runs the server. With no such Node.js, `serveRunner` rejects with a `NodeMissingError`, and no port opens.

```ts file=main.ts
import { NodeMissingError, serveRunner } from '@tsdocurator/runner';

try {
  const runner = await serveRunner({ port: 0 });
  console.log('The runner is ready.');
  await runner.close();
} catch (error) {
  if (!(error instanceof NodeMissingError)) throw error;
  console.error(error.message);
}
```

```text output
The runner is ready.
```
