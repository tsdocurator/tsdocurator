# @altjsdoc/runner-protocol

> **Status: milestone M9.** `altjsdoc` is a placeholder name.

This package is the **altjsdoc Runner Protocol**: how a docs site asks a server to run an example. altjsdoc does not compile or run code. You supply the server, in any language. [`@altjsdoc/runner`](../runner/README.md) is a server to start from.

To check your first message, see [Get started](getting-started.md).

The package has:

- `schema/messages.schema.json`: the JSON Schema of every message
- `fixtures/valid.json` and `fixtures/invalid.json`: messages to test a schema or a parser with
- `runConformance`: 29 rules that a server must follow, for both transports
- TypeScript types and the error codes
- `sandboxPage`: the page that runs `web` examples on an origin of its own

## Messages

The envelope is JSON-RPC 2.0, with no batches. A receiver ignores the fields that it does not know.

| Method                | Direction                | Purpose                                                                                          |
| --------------------- | ------------------------ | ------------------------------------------------------------------------------------------------ |
| `initialize`          | client → server, request | The first request: the protocol version and a token. The result has the runtimes and the limits. |
| `environment/prepare` | client → server, request | Installs the packages of a manifest. The hash is `sha256-` and 64 hexadecimal digits.            |
| `run/start`           | client → server, request | Compiles and starts a program. The result has the `runId`.                                       |
| `run/stdin`           | client → server          | Adds text to the input of a run, or ends the input.                                              |
| `run/stop`            | client → server          | Stops a run.                                                                                     |
| `run/output`          | server → client          | A piece of the output, with its stream and its number.                                           |
| `run/exit`            | server → client          | The last message of a run: the reason, the exit code and the time.                               |
| `$/cancelRequest`     | client → server          | Cancels a request with no response yet. The server still answers it.                             |
| `ping`                | both, request            | The other side is there. The result is `{}`.                                                     |

A runtime has the kind `server` or `web`. For `web`, the result of `run/start` has `module.code`: one ES module with no imports, which the page runs in a sandbox. No other message follows.

## Transports

Both have the same host and path.

- **WebSocket:** one message in each text frame.
- **HTTP:** a `GET` with `Accept: text/event-stream` opens the session. The first event is `session`, with the data `{"post":"/?session=<id>"}`. Then each event is one message. The client sends each of its messages with a `POST` to that address, and the server answers `202`.

A session ends with its connection, and its runs end with it.

## The sandbox page

A `web` example needs a real origin for storage, files, locks and `history.pushState`. The docs can show it on a page of another origin, with the config option `playground.sandbox`. `altjsdoc build` writes this page, and your server can give it too:

```ts
import { sandboxPage } from '@altjsdoc/runner-protocol';

response.setHeader('content-type', 'text/html; charset=utf-8');
response.setHeader('content-security-policy', 'frame-ancestors https://docs.example.com');
response.setHeader('origin-agent-cluster', '?1');
response.end(sandboxPage('https://docs-sandbox.example.net/'));
```

Give the page a host name that has no other use. Refuse its origin in your server, or a program in the page can start programs there.

## Security

A server that runs the code of readers is a target. These rules are part of the conformance check:

- Check the `Origin` header of both transports, and refuse an unknown site. A browser does not apply CORS to a WebSocket, so any website can connect to a server on the computer of its reader.
- Refuse the origin `null`. Every sandboxed frame and every local file has it.
- Take the token only from `initialize`, never from an address.
- Give a run no file, no variable and no process of the server.

The protocol cannot check the isolation itself. That is the job of your server.

## Check a server

```ts
import { runConformance } from '@altjsdoc/runner-protocol';

const results = await runConformance({ url: 'ws://127.0.0.1:4280' });
for (const { rule, transport, detail } of results.filter((each) => each.status === 'fail')) {
  console.error(`${transport} ${rule}: ${detail}`);
}
```

The check has programs in JavaScript and TypeScript. For a server with another language, give `programs`: the same small programs in that language.
