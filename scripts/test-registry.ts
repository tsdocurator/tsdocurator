/**
 * @fileoverview
 * @summary A registry in memory, for the scripts that install the packages as a user does before anything is published.
 * @description
 * ```text
 *   scripts/publish.ts --> startRegistry() --> pnpm install, in a folder outside the repository
 * ```
 *
 * The registry has only the packages of tsdocurator. The packages of other people come from npm.
 * @author MathAid
 */

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

/**
 * @summary The end of a program.
 */
export interface IEnd {
  /** The exit code. */
  readonly status: number | null;
  /** Everything that it wrote. */
  readonly text: string;
}

/**
 * @summary Runs a program, while the registry of this process answers.
 * @param {string} program The program.
 * @param {readonly string[]} args The arguments: plain words.
 * @param {string} cwd The working folder.
 * @param {NodeJS.ProcessEnv} [env] The environment.
 * @returns {Promise<IEnd>} The exit code and the output.
 */
export function start(
  program: string,
  args: readonly string[],
  cwd: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<IEnd> {
  const isCommandFile = process.platform === 'win32' && program === 'pnpm';
  return new Promise((done, fail) => {
    const child = spawn(
      isCommandFile ? [program, ...args].join(' ') : program,
      isCommandFile ? [] : args,
      { cwd, env, shell: isCommandFile },
    );
    let text = '';
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding('utf8').on('data', (chunk: string) => {
        text += chunk;
      });
    }
    child.on('error', fail);
    child.on('close', (status) => done({ status, text }));
  });
}

/**
 * @summary What a client sends for a new version.
 */
export interface IPublishBody {
  /** The name of the package. */
  readonly name: string;
  /** The npm tags. */
  readonly 'dist-tags': Readonly<Record<string, string>>;
  /** The manifests, by version. */
  readonly versions: Readonly<Record<string, Record<string, unknown>>>;
  /** The tarballs, by file name. */
  readonly _attachments: Readonly<
    Record<
      string,
      Readonly<{
        /** The file, in base64. */
        data: string;
      }>
    >
  >;
}

/**
 * @summary A registry in memory.
 */
export interface ITestRegistry {
  /** The address. */
  readonly url: string;
  /** What was published, by package name. */
  readonly published: ReadonlyMap<string, IPublishBody>;
  /** The `Authorization` header of each publish. */
  readonly tokens: readonly string[];
  /** Stops the server. */
  readonly close: () => Promise<void>;
}

/**
 * @summary Starts a registry that keeps the packages in memory.
 * @returns {Promise<ITestRegistry>} The registry.
 */
export async function startRegistry(): Promise<ITestRegistry> {
  const published = new Map<string, IPublishBody>();
  const tokens: string[] = [];
  let url = '';
  const server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      if (request.method === 'PUT') {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as IPublishBody;
        published.set(body.name, body);
        tokens.push(request.headers.authorization ?? 'none');
        response.writeHead(201).end('{}');
        return;
      }
      const [, name = '', file] = /^\/(@[^/]+\/[^/]+)(?:\/-\/(.+))?$/.exec(path) ?? [];
      const body = published.get(name);
      if (body === undefined) {
        response.writeHead(404).end('{}');
        return;
      }
      const [data] = Object.values(body._attachments);
      if (file !== undefined) {
        response.end(Buffer.from(data?.data ?? '', 'base64'));
        return;
      }
      const versions = Object.fromEntries(
        Object.entries(body.versions).map(([version, manifest]) => [
          version,
          {
            ...manifest,
            dist: {
              ...(manifest.dist as object),
              tarball: `${url}${name}/-/${name.split('/')[1]}-${version}.tgz`,
            },
          },
        ]),
      );
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify({ name, 'dist-tags': body['dist-tags'], versions }));
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  return {
    url,
    published,
    tokens,
    close: () =>
      new Promise((done) => {
        server.closeAllConnections();
        server.close(() => done());
      }),
  };
}
