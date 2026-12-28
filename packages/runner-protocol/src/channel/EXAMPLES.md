# Examples: the channels

One function opens a WebSocket or an HTTP stream, and the two work in the same way.

## Send a message and get the answers

<!-- example id="runner-protocol/channel" runtime="none" -->

With `http`, the server sends its messages as server-sent events. The first event names the address for the messages of the client. This server sends each message back.

```ts file=main.ts
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import { openChannel } from '@tsdocurator/runner-protocol';

let events: ServerResponse | undefined;
const server = createServer((request, response) => {
  if (request.method === 'GET') {
    events = response.writeHead(200, { 'content-type': 'text/event-stream' });
    events.write('event: session\ndata: {"post":"/?session=1"}\n\n');
    return;
  }
  request.on('data', (chunk) => events?.write(`data: ${chunk}\n\n`));
  request.on('end', () => response.writeHead(202).end());
});
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;

let show: (message: string) => void = () => undefined;
const answer = new Promise<string>((resolve) => (show = resolve));
const channel = await openChannel(url, {
  transport: 'http',
  onMessage: (message) => show(message),
  onClose: () => console.log('closed'),
});
channel.send('{"jsonrpc":"2.0","id":1,"method":"ping"}');
console.log(await answer);

channel.close();
server.close();
server.closeAllConnections();
```

```text output
{"jsonrpc":"2.0","id":1,"method":"ping"}
closed
```

## Say why a server cannot be reached

<!-- example id="runner-protocol/channel-error" runtime="none" -->

The promise rejects with a `ChannelError`. Its `code` is `timeout`, `refused` or `no-session`.

```ts file=main.ts
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { ChannelError, openChannel } from '@tsdocurator/runner-protocol';

const server = createServer((_request, response) => response.writeHead(403).end());
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;

for (const transport of ['http', 'websocket'] as const) {
  try {
    await openChannel(url, { transport, onMessage: () => undefined });
  } catch (error) {
    if (!(error instanceof ChannelError)) throw error;
    console.log(transport, error.code, error.message.replace(/ [a-z]+:\/\/\S+/, ''));
  }
}
server.close();
server.closeAllConnections();
```

```text output
http refused The server answered with the status 403.
websocket refused The server refused the WebSocket.
```
