# @tsdocurator/runner

> **Status: milestone M9.**

This package is the reference server of the [tsdocurator Runner Protocol](../runner-protocol/README.md). It compiles and runs the examples of a docs site on Node.js, and it compiles them for the page of the reader.

To run your first program from a script, see [Get started](getting-started.md).

> **This server is not hardened.** It is for your computer, or for a network of people that you trust. For a public site, run it in containers or micro-VMs with no network, or write a server for the protocol.

## Start it

```bash
tsdocurator-runner --workspace .
```

Then put its address in the config of the docs, and build the site again:

```yaml
playground:
  server: ws://127.0.0.1:4280
  sandbox: http://sandbox.localhost:4280/
```

The server also gives the page at `sandbox`. It runs the examples for a browser that need storage, on an origin of its own.

| Option                     | Purpose                                                                                                                                                                      |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--workspace <folder>`     | The examples import the packages of this workspace from their source, with no build.                                                                                         |
| `--environment <file>`     | A `package.json` with packages for the examples. Repeat it for more.                                                                                                         |
| `--port <number>`          | The port. Default: 4280.                                                                                                                                                     |
| `--host <address>`         | The address to listen on. Default: `127.0.0.1`, this computer only.                                                                                                          |
| `--origin <origin>`        | A site that can use the server, such as `https://docs.example.com`. Repeat it for more.                                                                                      |
| `--name <host>`            | A name of the server in its public address. Repeat it for more.                                                                                                              |
| `--sandbox <address>`      | The public address of the sandbox page, on a host name that leads to this server and has no other use. Default: `http://sandbox.localhost:<port>/`, on the default `--host`. |
| `TSDOCURATOR_RUNNER_TOKEN` | An environment variable: the token that each client must send.                                                                                                               |

A site on this computer can always use a server on this computer. Every other site needs `--origin`.

## What a run gets

- **Its files, and packages.** A program can import its own files, the packages of the workspace or of its environment, and the modules of Node.js.
- **No other file.** Node.js runs with `--permission`. A program cannot read a file outside its packages, write a file, start another program or see the variables of the server. You can start the runner itself with Bun or Deno, but they have no such option. So the runner then looks for Node.js 22.13 or later on `PATH`, and does not start without it.
- **Limits:** 10 seconds, 256 KB of output, 256 KB of source, 256 MB of memory, and two runs at the same time for each reader.

## What it does not do

- **The network is open** to a program. It can send requests to your network.
- It does not check types. It removes them, as a bundler does.
- It does not compile Vue, Svelte or Angular files.
- It installs only the manifests that you gave with `--environment`. A manifest from a client that you did not give is refused. The install runs no scripts of the packages.
- A package of the workspace whose `exports` do not lead back to `src` needs its build.

## Use it as a library

```ts
import { serveRunner } from '@tsdocurator/runner';

const runner = await serveRunner({ port: 4280, workspace: '.', limits: { timeoutMs: 5000 } });
console.log(runner.url);
await runner.close();
```
