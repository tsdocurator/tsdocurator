/**
 * @fileoverview
 * @summary Tests of the client of the playground with the reference server: both transports, runs, stops, environments and lost servers.
 * @description
 * The page loads WebKrnl and this client from the site. The test loads the same files in
 * Node.js, which has `WebSocket` and `fetch`. It has no `EventSource`, so the test has a small
 * one.
 *
 * ```text
 *   runner-client.js  -- WebKrnl Realtime -->  WebSocket or HTTP  -->  @altjsdoc/runner
 * ```
 * @author MathAid
 */

import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { serveRunner, type IRunningRunner } from '@altjsdoc/runner';
import { ERROR_CODE, type IRunExitParams } from '@altjsdoc/runner-protocol';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  createRunnerClient,
  type IBrowserParts,
  type IRunnerClient,
  type IWebkrnlParts,
  type RunnerClientError,
} from '../assets/js/runner-client.js';
import { VENDORED_MODULES } from '../src/index.ts';

/**
 * @summary An event of the small event source.
 */
interface ITestEvent {
  /** The data of the event. */
  readonly data: string;
}

/**
 * @summary A small `EventSource`: one connection, with no new try.
 */
class TestEventSource {
  /** Gets the events with no name. */
  onmessage: ((event: ITestEvent) => void) | null = null;

  /** Gets the end of the connection. */
  onerror: (() => void) | null = null;

  /** The listeners of the events with a name. */
  readonly #listeners = new Map<string, (event: ITestEvent) => void>();

  /** Ends the request. */
  readonly #controller = new AbortController();

  /**
   * @summary Connects.
   * @param {string} url The address.
   */
  constructor(url: string) {
    void this.#read(url)
      .catch(() => undefined)
      .then(() => this.onerror?.());
  }

  /**
   * @summary Adds the listener of an event.
   * @param {string} name The name.
   * @param {(event: ITestEvent) => void} listener The listener.
   * @returns {void}
   */
  addEventListener(name: string, listener: (event: ITestEvent) => void): void {
    this.#listeners.set(name, listener);
  }

  /**
   * @summary Ends the connection.
   * @returns {void}
   */
  close(): void {
    this.onerror = null;
    this.#controller.abort();
  }

  /**
   * @summary Reads the stream to its end.
   * @param {string} url The address.
   * @returns {Promise<void>}
   */
  async #read(url: string): Promise<void> {
    const response = await fetch(url, {
      headers: { accept: 'text/event-stream' },
      signal: this.#controller.signal,
    });
    let text = '';
    const decoder = new TextDecoder();
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      text += decoder.decode(chunk, { stream: true });
      for (let end = text.indexOf('\n\n'); end >= 0; end = text.indexOf('\n\n')) {
        const lines = text.slice(0, end).split('\n');
        text = text.slice(end + 2);
        const field = (name: string): string | undefined =>
          lines.find((line) => line.startsWith(`${name}: `))?.slice(name.length + 2);
        const event = { data: field('data') ?? '' };
        const name = field('event');
        if (name === undefined) {
          if (event.data !== '') {
            this.onmessage?.(event);
          }
        } else {
          this.#listeners.get(name)?.(event);
        }
      }
    }
  }
}

/** The browser functions, with every transport. */
const BROWSER: IBrowserParts = {
  WebSocket: globalThis.WebSocket,
  EventSource: TestEventSource,
  fetch: (...args: Parameters<typeof fetch>) => fetch(...args),
};

/** A WebSocket behind a proxy that does not know it: it never opens. */
class NoWebSocket {
  /** Gets the end of the connection. */
  onclose: ((event: object) => void) | null = null;

  /** Fails, as a browser does, after the constructor. */
  constructor() {
    setTimeout(() => this.onclose?.({ code: 1006 }), 1);
  }

  /** Does nothing. */
  close(): void {}
}

/**
 * @summary Loads the parts of WebKrnl that the page loads, from the same files.
 * @returns {Promise<IWebkrnlParts>} The parts.
 */
async function webkrnl(): Promise<IWebkrnlParts> {
  const path = VENDORED_MODULES['@webkrnl/transport/realtime'] ?? '';
  const dist = dirname(fileURLToPath(import.meta.resolve('@webkrnl/transport')));
  const realtime = (await import(
    pathToFileURL(join(dist, path.slice('transport/'.length))).href
  )) as IWebkrnlParts;
  // The type files of the canary build have no file extensions, so TypeScript finds no `Kernel`.
  const core = (await import('@webkrnl/core')) as unknown as IWebkrnlParts;
  return {
    Kernel: core.Kernel,
    createRealtime: realtime.createRealtime,
    REALTIME_ID: realtime.REALTIME_ID,
  };
}

/**
 * @summary What a run gave.
 */
interface IReport {
  /** The text of stdout. */
  readonly stdout: string;
  /** The end. */
  readonly exit: IRunExitParams;
}

/**
 * @summary Runs one file on Node.js to its end.
 * @param {IRunnerClient} client The client.
 * @param {string} code The code.
 * @param {string} [environment] The hash of the environment.
 * @returns {Promise<IReport>} The report.
 */
function run(client: IRunnerClient, code: string, environment?: string): Promise<IReport> {
  return new Promise((resolve, reject) => {
    let stdout = '';
    client
      .start(
        {
          runtime: 'node',
          files: [{ name: 'main.ts', code }],
          entry: 'main.ts',
          ...(environment === undefined ? {} : { environment }),
        },
        {
          onOutput: (stream, text) => {
            stdout += stream === 'stdout' ? text : '';
          },
          onExit: (exit) => resolve({ stdout, exit }),
          onLost: reject,
        },
      )
      .catch(reject);
  });
}

/** The server of the tests. */
let runner: IRunningRunner;

/** The clients to close. */
const clients: IRunnerClient[] = [];

/**
 * @summary Makes a client of the server.
 * @param {IBrowserParts} [browser] The browser functions.
 * @param {string} [url] The address.
 * @param {number} [idleMs] The time with no run before it leaves.
 * @returns {IRunnerClient} The client.
 */
function clientOf(browser = BROWSER, url = runner.url, idleMs = 60_000): IRunnerClient {
  const client = createRunnerClient({ url, webkrnl, browser, idleMs });
  clients.push(client);
  return client;
}

beforeAll(async () => {
  runner = await serveRunner({ port: 0 });
});

afterAll(async () => {
  await Promise.all(clients.map((client) => client.close()));
  await runner.close();
});

describe.each([
  ['WebSocket', BROWSER],
  ['HTTP, when a WebSocket does not open', { ...BROWSER, WebSocket: NoWebSocket }],
])('the client of the playground over %s', (_name, browser) => {
  it('gets the runtimes, and the output of a run in its order', async () => {
    const client = clientOf(browser);
    const info = await client.connect();
    expect(info.runtimes.map(({ id, kind }) => [id, kind])).toEqual([
      ['node', 'server'],
      ['web', 'web'],
    ]);
    const code = 'for (let n: number = 0; n < 200; n += 1) console.log(n);';
    const { stdout, exit } = await run(client, code);
    expect(stdout.trim().split('\n').map(Number)).toEqual(Array.from({ length: 200 }, (_, n) => n));
    expect(exit).toMatchObject({ reason: 'exit', code: 0 });
    // The second run uses the same connection.
    expect((await run(client, 'console.log("again");')).stdout).toBe('again\n');
  });

  it('gets a module for the page, and no more messages', async () => {
    const started = await clientOf(browser).start(
      {
        runtime: 'web',
        files: [{ name: 'a.ts', code: 'console.log(1 as number)' }],
        entry: 'a.ts',
      },
      { onOutput: () => undefined, onExit: () => undefined, onLost: () => undefined },
    );
    expect(started.module?.code).toContain('console.log(1)');
  });

  it('stops a run', async () => {
    const client = clientOf(browser);
    const exit = await new Promise<IRunExitParams>((resolve, reject) => {
      let stop = (): void => undefined;
      client
        .start(
          {
            runtime: 'node',
            files: [{ name: 'a.ts', code: 'console.log("on"); setInterval(() => {}, 1000);' }],
            entry: 'a.ts',
          },
          { onOutput: () => stop(), onExit: resolve, onLost: reject },
        )
        .then((started) => {
          stop = started.stop;
          // The output can come before this line.
          setTimeout(stop, 500);
        }, reject);
    });
    expect(exit.reason).toBe('stopped');
  });

  it('gives the problems of a source that does not compile', async () => {
    const failure = run(clientOf(browser), 'const a = ;');
    await expect(failure).rejects.toMatchObject({
      kind: 'refused',
      code: ERROR_CODE.COMPILE_FAILED,
    });
    const error = (await failure.catch((reason: unknown) => reason)) as RunnerClientError;
    expect(error.data.diagnostics?.[0]).toMatchObject({ file: 'main.ts', line: 1 });
  });
});

describe('the client of the playground', () => {
  it('says that there is no server, and connects when there is one', async () => {
    const temporary = await serveRunner({ port: 0 });
    const { port } = new URL(temporary.url);
    await temporary.close();
    const client = clientOf(BROWSER, temporary.url);
    await expect(client.connect()).rejects.toMatchObject({ kind: 'unreachable' });
    const later = await serveRunner({ port: Number(port) });
    try {
      expect((await run(client, 'console.log("here");')).stdout).toBe('here\n');
    } finally {
      await later.close();
    }
  });

  it('gives the end of a run when the server stops, and connects again for the next one', async () => {
    const first = await serveRunner({ port: 0 });
    const { port } = new URL(first.url);
    const client = clientOf(BROWSER, first.url);
    const running = run(client, 'setInterval(() => {}, 1000);');
    const lost = expect(running).rejects.toMatchObject({ kind: 'lost' });
    await client.connect();
    setTimeout(() => void first.close(), 300);
    await lost;
    const second = await serveRunner({ port: Number(port) });
    try {
      expect((await run(client, 'console.log("back");')).stdout).toBe('back\n');
    } finally {
      await second.close();
    }
  });

  it('leaves a server that it does not use, and connects again', async () => {
    const client = clientOf(BROWSER, runner.url, 50);
    const before = await client.connect();
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(await client.connect()).not.toBe(before);
  });

  it('does not wait for a server longer than the page allows', async () => {
    /** A socket that never answers. */
    class SilentSocket {
      /** Does nothing. */
      close(): void {}
    }
    const client = clientOf({ ...BROWSER, WebSocket: SilentSocket });
    const began = performance.now();
    await expect(client.connect(200)).rejects.toMatchObject({ kind: 'unreachable' });
    expect(performance.now() - began).toBeLessThan(2000);
  });

  it('refuses an environment that the operator did not give, and runs nothing', async () => {
    const client = clientOf();
    const manifest = '{}';
    let installs = 0;
    await expect(
      client.prepare(
        'sha256-44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a',
        async () => manifest,
        () => {
          installs += 1;
        },
      ),
    ).rejects.toMatchObject({ kind: 'refused', code: ERROR_CODE.UNKNOWN_ENVIRONMENT });
    expect(installs).toBe(1);
  });
});
