# Get started with @tsdocurator/runner-protocol

> This guide works in a clone of the repository. To make the clone ready, see [Prepare the repository](../../howto.md#prepare-the-repository). For your own project, install `@tsdocurator/runner-protocol`.

In this guide you check messages of the protocol, and find the address of a server for each transport.

## Write a script

Save this file as `packages/runner-protocol/start.ts`. Git ignores it.

```ts file=start.ts
import { PROTOCOL_VERSION, schemaProblems, transportUrl } from '@tsdocurator/runner-protocol';

const start = {
  runtime: 'node',
  files: [{ name: 'main.ts', code: 'console.log(6 * 7);' }],
};

console.log('version', PROTOCOL_VERSION);
console.log(schemaProblems('IRunStartParams', start));
console.log(schemaProblems('IRunStartParams', { ...start, entry: 'main.ts' }));
console.log(transportUrl('wss://run.example.com/', 'http'));
```

## Run it

```bash
cd packages/runner-protocol
node start.ts
```

```text output
version 1
[ "must have required property 'entry'." ]
[]
https://run.example.com/
```

## What happened

- `schemaProblems` checks a value against one type of the protocol. The first message has no `entry`, so the function gives one sentence for it. The second message is correct.
- The same schema is in `schema/messages.schema.json`, for a server in another language.
- A server has one host and one path for both transports. `transportUrl` changes only the scheme.

## Next steps

- To write a server, start with the [messages](README.md#messages) and the [security rules](README.md#security).
- To test your server, call `runConformance` with its address. It checks every rule of the protocol on both transports.
- To run a server that exists already, use [`@tsdocurator/runner`](../runner/getting-started.md).
