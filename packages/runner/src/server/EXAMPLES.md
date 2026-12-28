# Examples: the runner server

One function starts a server that compiles and runs the examples of a site.

## Run an example from a program

<!-- example id="runner/serve" runtime="none" -->

`port: 0` takes a free port, which is correct for a test. The client speaks the runner protocol, over a WebSocket or over HTTP.

```ts file=main.ts
import { serveRunner } from '@tsdocurator/runner';
import { openChannel, PROTOCOL_VERSION } from '@tsdocurator/runner-protocol';

const runner = await serveRunner({ port: 0 });
let stop = (): void => undefined;
const end = new Promise<void>((resolve) => (stop = resolve));

const channel = await openChannel(runner.url, {
  transport: 'websocket',
  onMessage(text) {
    const { method, params } = JSON.parse(text);
    if (method === 'run/output') console.log(params.stream, JSON.stringify(params.data));
    if (method === 'run/exit') {
      console.log(params.reason, params.code);
      stop();
    }
  },
});
const request = (id: number, method: string, params: object): void =>
  channel.send(JSON.stringify({ jsonrpc: '2.0', id, method, params }));

const client = { name: 'example', version: '1.0.0' };
request(1, 'initialize', { protocolVersion: PROTOCOL_VERSION, client });
const files = [{ name: 'main.ts', code: 'const answer: number = 42;\nconsole.log(answer);' }];
request(2, 'run/start', { runtime: 'node', files, entry: 'main.ts' });

await end;
channel.close();
await runner.close();
```

```text output
stdout "42\n"
exit 0
```

## Give the programs less time

<!-- example id="runner/limits" runtime="none" -->

`DEFAULT_LIMITS` has the limits of a run. A client sees the limits of the server in the answer to `initialize`, so the page can show them.

```ts file=main.ts
import { DEFAULT_LIMITS, serveRunner } from '@tsdocurator/runner';

console.log(DEFAULT_LIMITS);
const runner = await serveRunner({ port: 0, limits: { timeoutMs: 2000, runs: 1 } });
console.log(new URL(runner.url).hostname, new URL(runner.sandbox ?? '').hostname);
await runner.close();
```

```text output
{ timeoutMs: 10000, outputBytes: 262144, sourceBytes: 262144, runs: 2 }
127.0.0.1 sandbox.localhost
```
