# Examples: the conformance runner

It checks a server against the runner protocol, one rule at a time, over each transport.

## Check one rule of your server

<!-- example id="runner-protocol/conformance" runtime="none" -->

With no `rules`, it checks all of them. This server sends the same text to each request, so it does not keep the rule.

```ts file=main.ts
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { CONFORMANCE_RULES, runConformance } from '@tsdocurator/runner-protocol';

const server = createServer((_request, response) => response.end('Hello.'));
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;

console.log('ping is a rule:', CONFORMANCE_RULES.includes('ping'));
const results = await runConformance({ url, rules: ['ping'], timeoutMs: 1000 });
for (const { rule, transport, status } of results) console.log(rule, transport, status);
console.log(
  'the server passes:',
  results.every(({ status }) => status !== 'fail'),
);

server.close();
server.closeAllConnections();
```

```text output
ping is a rule: true
ping websocket fail
ping http fail
the server passes: false
```
