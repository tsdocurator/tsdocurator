# Get started with @altjsdoc/runner

> `altjsdoc` is a placeholder name. The packages are not published yet, so this guide works in a clone of the repository. To make the clone ready, see [Set up the repository](../../howto.md#set-up-the-repository).

In this guide you start the reference server, and run a small program on it.

> **The server is not hardened.** Use it on your computer, or in a network of people that you trust.

## Write a script

Save this file as `packages/runner/start.ts`. Git ignores it.

```ts file=start.ts
import { serveRunner } from '@altjsdoc/runner';
import { openChannel, PROTOCOL_VERSION } from '@altjsdoc/runner-protocol';

const runner = await serveRunner({ port: 0 });
const channel = await openChannel(runner.url, {
  onMessage(text) {
    const { method, params } = JSON.parse(text);
    if (method === 'run/output') {
      console.log(params.stream, params.data.trim());
    } else if (method === 'run/exit') {
      console.log(params.reason, params.code);
      channel.close();
      void runner.close();
    }
  },
});

const request = (id: number, method: string, params: object): void =>
  channel.send(JSON.stringify({ jsonrpc: '2.0', id, method, params }));

request(1, 'initialize', {
  protocolVersion: PROTOCOL_VERSION,
  client: { name: 'start', version: '1.0.0' },
});
request(2, 'run/start', {
  runtime: 'node',
  files: [{ name: 'main.ts', code: 'const six: number = 6; console.log(six * 7);' }],
  entry: 'main.ts',
});
```

## Run it

```bash
cd packages/runner
node start.ts
```

```text output
stdout 42
exit 0
```

## What happened

- `serveRunner` starts the server on this computer only. Port `0` picks a free port.
- `openChannel` connects to the server. The first request must be `initialize`.
- `run/start` sends the files of the program. The server removes the types and starts Node.js in a new process, which cannot read your files.
- Each piece of output is a `run/output` message. `run/exit` is the last message of a run.

## Next steps

- To run the examples of your docs, start the server from the command line in your workspace, and put its address in the config of the docs. The [README](README.md#start-it) has both steps.
- To let another site use your server, name it with `--origin`.
- To set the limits of a run, give `limits` to `serveRunner`.
