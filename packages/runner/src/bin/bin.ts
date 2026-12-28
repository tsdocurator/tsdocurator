#!/usr/bin/env node
/**
 * @fileoverview
 * @summary The `tsdocurator-runner` executable: starts the reference server.
 * @description
 * The token comes from an environment variable, because every user of a computer can see the
 * arguments of a program.
 *
 * @example
 * Run the examples of a workspace, for a site on this computer
 * ```bash
 * tsdocurator-runner --workspace .
 * ```
 *
 * @example
 * Accept one more site, with an environment
 * ```bash
 * tsdocurator-runner --workspace . --environment docs/examples.package.json --origin https://docs.example.com
 * ```
 * @author MathAid
 */

import { parseArgs } from 'node:util';

import { serveRunner } from '../server/index.ts';

/** The text of `--help`. */
const HELP = `Usage: tsdocurator-runner [options]

Compiles and runs the examples of a tsdocurator site. Not hardened for a public network.

Options:
  --workspace <folder>      Use the packages of this workspace from their source.
  --environment <file>      A package.json with packages for the examples. Repeat it for more.
  --port <number>           The port. Default: 4280.
  --host <address>          The address to listen on. Default: 127.0.0.1, this computer only.
  --origin <origin>         A site that can use the server. Repeat it for more.
                            The sites of this computer always can, on the default address.
  --name <host>             A name of the server in its public address. Repeat it for more.
  --sandbox <address>       The public address of the sandbox page, on a host name that has no
                            other use. Default: http://sandbox.localhost:<port>/ on the default
                            address.
  --help                    Show this text.

Environment variables:
  TSDOCURATOR_RUNNER_TOKEN     The token that each client must send.
`;

/**
 * @summary Reads the arguments and starts the server.
 * @returns {Promise<void>}
 * @throws {RangeError} When the port is not a port.
 */
async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      workspace: { type: 'string' },
      environment: { type: 'string', multiple: true },
      port: { type: 'string' },
      host: { type: 'string' },
      origin: { type: 'string', multiple: true },
      name: { type: 'string', multiple: true },
      sandbox: { type: 'string' },
      help: { type: 'boolean' },
    },
  });
  if (values.help === true) {
    process.stdout.write(HELP);
    return;
  }
  const port = Number(values.port ?? 4280);
  if (!Number.isInteger(port) || port < 0 || port > 65_535) {
    throw new RangeError(`"${values.port}" is not a port.`);
  }
  const token = process.env['TSDOCURATOR_RUNNER_TOKEN'];
  const runner = await serveRunner({
    port,
    ...(values.host === undefined ? {} : { host: values.host }),
    ...(values.workspace === undefined ? {} : { workspace: values.workspace }),
    environments: values.environment ?? [],
    origins: values.origin ?? [],
    hosts: values.name ?? [],
    ...(values.sandbox === undefined ? {} : { sandbox: values.sandbox }),
    ...(token === undefined || token === '' ? {} : { token }),
  });
  console.log(`The runner listens on ${runner.url}`);
  if (runner.sandbox !== undefined) {
    console.log(`The sandbox page for web examples is ${runner.sandbox}`);
  }
  if (!/^ws:\/\/(?:127\.0\.0\.1|localhost|\[::1\])[:/]/.test(runner.url)) {
    console.warn(
      'warning: other computers can reach this server, and it runs the code that they send. It is not hardened for a public network.',
    );
  }
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => void runner.close().then(() => process.exit(0)));
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
