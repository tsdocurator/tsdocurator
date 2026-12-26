/**
 * @fileoverview
 * @summary The exit check of milestone M9: a reader edits and runs the examples of a built site in Chrome, with the reference runner.
 * @description
 * Build the site first, with the address of a runner on this computer in the config:
 *
 * ```json
 * { "playground": { "server": "ws://127.0.0.1:4280" } }
 * ```
 *
 * The script reads the address from the site, starts the reference runner there with the
 * packages of the workspace, and serves the site. Then it checks:
 *
 * ```text
 *   reader    no connection before Run, run, edit, errors, Stop, too much output, a page of the example
 *   sandbox   a program in the page cannot read the storage, the cookies or the document (R-22)
 *   server    HTTP when a WebSocket does not open, a public site with a runner on this
 *             computer, and the text when there is no runner
 *   examples  each example runs on `web` and prints its expected output
 *   views     axe and sideways scroll with an open editor, at four sizes in four themes
 * ```
 *
 * The other parts use the first example for every runtime, or the one of `--example`. It must
 * not need storage.
 *
 * Some examples need storage or navigation, which the sandbox does not have. The script lists them and does
 * not count them as failures, but only when the page tells the reader the reason.
 *
 * @example
 * Check a workspace
 * ```bash
 * node scripts/check-playground.ts --site docs-out --workspace . --out .playground-check
 * ```
 * @example
 * Only the reader and the sandbox
 * ```bash
 * node scripts/check-playground.ts --site docs-out --workspace . --only reader,sandbox
 * ```
 * @author MathAid
 */

// The functions that run in the page use the DOM types.
/// <reference lib="dom" />

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { serveRunner } from '@altjsdoc/runner';
import { serveSite } from '@altjsdoc/site';
import type { Browser, Locator, Page } from 'playwright-core';

import { axeSource, launchChrome, runAxe, SIZES, THEMES } from './page-checks.ts';

/**
 * @summary A page of the site with examples that can run.
 */
interface IExamplePage {
  /** The path in the site. */
  readonly path: string;
  /** The ids of the examples, with their runtimes. */
  readonly examples: ReadonlyMap<string, readonly string[]>;
}

/**
 * @summary What the page shows after a run.
 */
interface IShown {
  /** The text of the status. */
  readonly status: string;
  /** The output. */
  readonly output: string;
}

/**
 * @summary An example that did not print its expected output.
 */
interface IDifferent extends IShown {
  /** The id of the example. */
  readonly id: string;
  /** Whether the page says that the sandbox does not have what the example needs. */
  readonly sandbox: boolean;
}

/** The names of the parts. */
const PARTS = ['reader', 'sandbox', 'server', 'examples', 'views'] as const;

/** The longest time of one run in the page, in milliseconds. */
const RUN_MS = 20_000;

/** The longest time of an example, in milliseconds. */
const EXAMPLE_MS = 6000;

/** The note of the page about a program that uses something that the sandbox does not have. */
const SANDBOX_NOTE = /which this sandbox does not have/;

/** The checks that failed. */
const failures: string[] = [];

/**
 * @summary Records the result of a check, and prints it.
 * @param {string} name The name of the check.
 * @param {boolean} ok Whether it passed.
 * @param {string} [detail] What the page showed.
 * @returns {void}
 */
function record(name: string, ok: boolean, detail = ''): void {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${detail.slice(0, 400)}`}`);
  if (!ok) {
    failures.push(name);
  }
}

/**
 * @summary Finds the pages of the first locale with examples that can run.
 * @param {string} site The folder of the site.
 * @returns {IExamplePage[]} The pages.
 */
function examplePages(site: string): IExamplePage[] {
  const start = /url=([^/"]+\/[^/"]+)\//.exec(readFileSync(join(site, 'index.html'), 'utf8'))?.[1];
  return readdirSync(join(site, start ?? ''), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name === 'index.html')
    .map((entry) => join(entry.parentPath, entry.name))
    .map((file) => ({
      path: relative(site, file).split('\\').join('/'),
      examples: new Map(
        [
          ...readFileSync(file, 'utf8').matchAll(
            /ajd-example-item" id="([^"]+)" data-play="([^"]+)"/g,
          ),
        ].map(([, id = '', runtimes = '']) => [id, runtimes.split(' ')] as const),
      ),
    }))
    .filter(({ examples }) => examples.size > 0);
}

/**
 * @summary Opens a page, and waits for its playground.
 * @param {Page} page The page.
 * @param {string} url The address.
 * @returns {Promise<void>}
 */
async function open(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await page.locator('.ajd-play').first().waitFor({ state: 'attached' });
}

/**
 * @summary Returns the accordion of an example, open.
 * @param {Page} page The page.
 * @param {string} id The id.
 * @returns {Promise<Locator>} The accordion.
 */
async function example(page: Page, id: string): Promise<Locator> {
  const item = page.locator(`[id="${id}"]`);
  await item.evaluate((node) => {
    (node as HTMLDetailsElement).open = true;
  });
  return item;
}

/**
 * @summary Selects a runtime and starts the example.
 * @param {Locator} item The accordion.
 * @param {string} runtime The runtime.
 * @returns {Promise<void>}
 */
async function start(item: Locator, runtime: string): Promise<void> {
  await item.locator('.ajd-play-runtimes label', { hasText: runtime }).click();
  await item.locator('.ajd-play-run').click();
}

/**
 * @summary Waits for the end of a run, and returns what the page shows.
 * @param {Locator} item The accordion.
 * @param {number} [timeout] The longest time to wait, in milliseconds.
 * @returns {Promise<IShown>} The status and the output.
 */
async function ended(item: Locator, timeout = RUN_MS): Promise<IShown> {
  await item.locator('.ajd-play-run').waitFor({ state: 'visible', timeout });
  return {
    status: (await item.locator('.ajd-play-status').textContent()) ?? '',
    output: (await item.locator('.ajd-play-output code').textContent()) ?? '',
  };
}

/**
 * @summary Puts code in the editor of an example.
 * @param {Locator} item The accordion.
 * @param {string} code The code.
 * @returns {Promise<void>}
 */
async function edit(item: Locator, code: string): Promise<void> {
  const button = item.locator('.ajd-play-edit');
  if (await button.isVisible()) {
    await button.click();
  }
  await item.locator('textarea').first().fill(code);
}

/**
 * @summary Runs code in the editor of an example.
 * @param {Locator} item The accordion.
 * @param {string} runtime The runtime.
 * @param {string} code The code.
 * @returns {Promise<IShown>} The status and the output.
 */
async function runCode(item: Locator, runtime: string, code: string): Promise<IShown> {
  await edit(item, code);
  await start(item, runtime);
  return ended(item);
}

/**
 * @summary Checks what a reader does: run, edit, read an error and stop.
 * @param {Page} page A new page.
 * @param {string} url The address of the page with examples.
 * @param {string} id An example for every runtime.
 * @returns {Promise<void>}
 */
async function checkReader(page: Page, url: string, id: string): Promise<void> {
  const sockets: string[] = [];
  page.on('websocket', (socket) => sockets.push(socket.url()));
  await open(page, url);
  await page.waitForLoadState('networkidle');
  record('the page connects to nothing before Run', sockets.length === 0, sockets.join(' '));

  const item = await example(page, id);
  const expected = ((await item.locator('.ajd-example-output code').textContent()) ?? '').trim();
  for (const runtime of ['node', 'web']) {
    await start(item, runtime);
    const { status, output } = await ended(item);
    record(
      `${id} prints its expected output on ${runtime} (${status})`,
      output.trim() === expected && status.startsWith(runtime),
      output,
    );
  }
  record('the examples share one connection', sockets.length === 1, sockets.join(' '));

  await item.locator('.ajd-play-edit').click();
  const source = await item.locator('textarea').first().inputValue();
  record(
    'the editor opens at the start of the source',
    await item
      .locator('textarea')
      .first()
      .evaluate((field: HTMLTextAreaElement) => field.selectionEnd === 0 && field.scrollLeft === 0),
  );
  for (const runtime of ['node', 'web']) {
    const { output } = await runCode(item, runtime, `${source}\nconsole.log('edited', { a: 1 });`);
    record(
      `an edited example runs on ${runtime}`,
      output.trim() === `${expected}\nedited { a: 1 }`,
      output,
    );
  }
  await item.locator('textarea').first().fill("console.log('from the keyboard');");
  await item.locator('textarea').first().press('Control+Enter');
  record('Ctrl+Enter runs', (await ended(item)).output === 'from the keyboard\n');

  const wrong = await runCode(item, 'node', 'const one = 1;\nconst two = ;');
  record(
    'a wrong source shows the place of the error',
    wrong.output.startsWith('main.ts:2:'),
    wrong.output,
  );
  for (const runtime of ['node', 'web']) {
    const thrown = await runCode(item, runtime, "throw new TypeError('No.');");
    record(
      `an error of the program shows on ${runtime} (${thrown.status})`,
      thrown.output.includes('TypeError: No.') && /exit code 1/.test(thrown.status),
      thrown.output,
    );
    await edit(item, "console.log('on'); await new Promise((done) => setTimeout(done, 60_000));");
    await start(item, runtime);
    await item.locator('.ajd-play-output code', { hasText: 'on' }).waitFor();
    await item.locator('.ajd-play-stop').click();
    const { status } = await ended(item);
    const focused = await item
      .locator('.ajd-play-run')
      .evaluate((node) => node === document.activeElement);
    record(
      `Stop ends a run on ${runtime}, and the focus stays`,
      status === 'Stopped.' && focused,
      status,
    );
    const flood = await runCode(
      item,
      runtime,
      "for (let line = 0; line < 9000; line += 1) console.log('x'.repeat(100));\nawait new Promise((done) => setTimeout(done, 5000));",
    );
    record(
      `too much output ends a run on ${runtime}`,
      flood.status === 'Stopped: too much output.',
      flood.status,
    );
  }

  await edit(
    item,
    "console.log('on'); await new Promise((done) => setTimeout(done, 50)); for (let n = 0; ; n += 1) { if (n < 0) console.log(n); }",
  );
  await start(item, 'web');
  await item.locator('.ajd-play-output code', { hasText: 'on' }).waitFor();
  await page.waitForTimeout(300);
  await item.locator('.ajd-play-stop').click({ timeout: 5000 });
  const looped = await ended(item);
  record('Stop ends an endless loop in the page', looped.status === 'Stopped.', looped.status);

  const frame = item.locator('iframe');
  await runCode(item, 'web', "document.body.innerHTML = '<h1>Hello</h1>';");
  await page.waitForFunction(
    () => (document.querySelector('.ajd-play-frame')?.clientHeight ?? 0) > 40,
    undefined,
    { timeout: 5000 },
  );
  record('the page of a web example shows', (await frame.count()) === 1);

  await item.locator('.ajd-play-reset').click();
  record(
    'Reset brings the source back',
    (await item.locator('textarea').count()) === 0 &&
      (await item.locator('[data-file] pre').first().textContent()) === source,
  );
}

/**
 * @summary Checks that a program in the page reaches nothing of the page (R-22).
 * @param {Page} page A new page.
 * @param {string} url The address of the page with examples.
 * @param {string} id An example for every runtime.
 * @returns {Promise<void>}
 */
async function checkSandbox(page: Page, url: string, id: string): Promise<void> {
  await open(page, url);
  await page.evaluate(() => {
    localStorage.setItem('secret', 'of the page');
    document.cookie = 'secret=of-the-page';
  });
  const item = await example(page, id);
  const { output } = await runCode(
    item,
    'web',
    `const page = window.parent as Window;
const tries: Record<string, () => unknown> = {
  'storage of the page': () => page.localStorage.getItem('secret'),
  'document of the page': () => page.document.cookie,
  'location of the page': () => page.location.href,
  'own storage': () => localStorage.getItem('secret'),
  'own cookies': () => document.cookie,
  'leave the page': () => { window.top!.location.href = 'about:blank#left'; },
};
for (const [name, read] of Object.entries(tries)) {
  try { console.log(name, '| READ', String(read())); } catch (error) { console.log(name, '|', (error as Error).name); }
}
console.log('window |', window.open('about:blank'));
console.log('origin |', self.origin);`,
  );
  record(
    'a program in the page reads nothing of the page',
    output ===
      [
        'storage of the page | SecurityError',
        'document of the page | SecurityError',
        'location of the page | SecurityError',
        'own storage | SecurityError',
        'own cookies | SecurityError',
        'leave the page | SecurityError',
        'window | null',
        'origin | null',
        '',
      ].join('\n'),
    output,
  );
  record('the page stays where it was', page.url().startsWith(url), page.url());
  const sandbox = await item.locator('iframe').getAttribute('sandbox');
  record('the frame has only allow-scripts', sandbox === 'allow-scripts', String(sandbox));

  // Another window of the page cannot write in the output.
  await page.evaluate(() => {
    window.postMessage({ altjsdoc: 'output', stream: 'stdout', text: 'forged' }, '*');
  });
  const after = await item.locator('.ajd-play-output code').textContent();
  record('a message that is not from the frame changes nothing', after === output, after ?? '');
}

/**
 * @summary Checks the HTTP transport of the page.
 * @param {Page} page A new page.
 * @param {string} url The address of the page with examples.
 * @param {string} id An example for every runtime.
 * @returns {Promise<void>}
 */
async function checkHttp(page: Page, url: string, id: string): Promise<void> {
  // A proxy that does not know WebSockets: the socket never opens.
  await page.addInitScript(() => {
    window.WebSocket = class {
      /** Gets the end of the connection. */
      onclose: ((event: object) => void) | null = null;
      /** Fails, as a browser does, after the constructor. */
      constructor() {
        setTimeout(() => this.onclose?.({ code: 1006 }), 1);
      }
      /** Does nothing. */
      close(): void {}
    } as unknown as typeof WebSocket;
  });
  await open(page, url);
  const item = await example(page, id);
  const { output, status } = await runCode(item, 'node', "console.log('over HTTP');");
  record('the page uses HTTP when a WebSocket does not open', output === 'over HTTP\n', status);
}

/**
 * @summary Checks a public site whose reader has the runner on their computer.
 * @description
 * Chrome lets a public page use a server on the computer only with the permission of the
 * reader. The check gives the site a public name and a public address space, first without the
 * permission and then with it.
 * @param {string} origin The origin of the site with its public name.
 * @param {string} path The path of the page with examples.
 * @param {string} id An example for every runtime.
 * @param {string} runner The host and the port of the runner.
 * @returns {Promise<void>}
 */
async function checkPublicSite(
  origin: string,
  path: string,
  id: string,
  runner: string,
): Promise<void> {
  const { hostname, port } = new URL(origin);
  const browser = await launchChrome([
    `--host-resolver-rules=MAP ${hostname} 127.0.0.1`,
    `--ip-address-space-overrides=127.0.0.1:${port}=public`,
    `--unsafely-treat-insecure-origin-as-secure=${origin}`,
  ]);
  try {
    for (const allowed of [false, true]) {
      const context = await browser.newContext();
      if (allowed) {
        await context.grantPermissions(['local-network-access'], { origin });
      }
      const page = await context.newPage();
      await open(page, `${origin}/${path}`);
      const item = await example(page, id);
      const { status, output } = await runCode(item, 'node', "console.log('from a public site');");
      record(
        `a public site ${allowed ? 'uses' : 'says how to allow'} a runner on this computer`,
        allowed
          ? output === 'from a public site\n'
          : status ===
              `Your browser blocks the runner at ${runner}. Allow it in the settings of this site.`,
        status,
      );
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

/**
 * @summary Runs every example of a page on `web`, and compares the output.
 * @param {Page} page A new page.
 * @param {string} base The address of the site.
 * @param {IExamplePage} entry The page.
 * @returns {Promise<IDifferent[]>} The examples with another output.
 */
async function checkExamples(page: Page, base: string, entry: IExamplePage): Promise<IDifferent[]> {
  const different: IDifferent[] = [];
  await open(page, `${base}${entry.path}`);
  for (const [id, runtimes] of entry.examples) {
    if (!runtimes.includes('web')) {
      continue;
    }
    const item = await example(page, id);
    const block = item.locator('.ajd-example-output code');
    const expected = (await block.count()) === 0 ? undefined : await block.textContent();
    await start(item, 'web');
    let shown = await ended(item, EXAMPLE_MS).catch(async () => {
      // The program waits for something that does not come. A reader selects Stop.
      await item.locator('.ajd-play-stop').click();
      return ended(item);
    });
    // A page has no end of the program: a timer can write after the module is done.
    for (let wait = 0; wait < 20 && expected != null; wait += 1) {
      if (shown.output.trim() === expected.trim() || SANDBOX_NOTE.test(shown.status)) {
        break;
      }
      await page.waitForTimeout(100);
      shown = await ended(item);
    }
    if (expected != null && shown.output.trim() !== expected.trim()) {
      different.push({ id, ...shown, sandbox: SANDBOX_NOTE.test(shown.status) });
    }
  }
  return different;
}

/**
 * @summary Checks the open playground at every size in every theme.
 * @param {Browser} browser The browser.
 * @param {string} url The address of the page with examples.
 * @param {string} id An example for every runtime.
 * @param {string} out The folder of the screenshots.
 * @param {number} jobs The number of views at the same time.
 * @returns {Promise<void>}
 */
async function checkViews(
  browser: Browser,
  url: string,
  id: string,
  out: string,
  jobs: number,
): Promise<void> {
  const axe = axeSource();
  const queue = [...THEMES];
  await Promise.all(
    Array.from({ length: jobs }, async () => {
      for (let theme = queue.shift(); theme !== undefined; theme = queue.shift()) {
        const context = await browser.newContext({
          viewport: { width: 1920, height: 1080 },
          colorScheme: theme.colorScheme,
          reducedMotion: 'reduce',
        });
        await context.addInitScript(
          (saved) => {
            localStorage.setItem('platform:theme', JSON.stringify(saved));
          },
          { colorScheme: theme.colorScheme, contrast: theme.contrast },
        );
        const page = await context.newPage();
        await open(page, url);
        const item = await example(page, id);
        await runCode(item, 'node', "console.log('out');\nconsole.error('A warning.');\n");
        const bar = item.locator('.ajd-play-bar');
        // One page for the four sizes: a reader turns the device or changes the window too.
        for (const size of SIZES) {
          await page.setViewportSize({ width: size.width, height: size.height });
          // The watch shows no code, so it has no playground.
          const watch = size.name === 'watch';
          if (!watch) {
            await bar.scrollIntoViewIfNeeded();
          }
          const right = (await bar.isVisible()) !== watch;
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          );
          // check-site.ts checks the rest of the page.
          const violations = await runAxe(page, axe, `[id="${id}"]`);
          await page.screenshot({ path: join(out, `${size.name}.${theme.name}.png`) });
          record(
            `the open playground on a ${size.name} in ${theme.name}`,
            right && violations.length === 0 && overflow === 0,
            `shown as it should: ${right}, overflow ${overflow}px, axe: ${violations.map((each) => `${each.rule} ${each.targets.join(' ')}`).join(', ')}`,
          );
        }
        await context.close();
      }
    }),
  );
}

/**
 * @summary Runs the parts of the check.
 * @returns {Promise<number>} The exit code: 0 when every check passes, 1 when one fails, 2 for wrong arguments.
 */
async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      site: { type: 'string' },
      workspace: { type: 'string' },
      out: { type: 'string', default: '.playground-check' },
      jobs: { type: 'string', default: '3' },
      example: { type: 'string' },
      only: { type: 'string', default: PARTS.join(',') },
    },
  });
  if (values.site === undefined || values.workspace === undefined) {
    console.error(
      'Usage: node scripts/check-playground.ts --site <built site> --workspace <root> [--out <folder>] [--jobs 3] [--example <id>] [--only reader,sandbox,server,examples,views]',
    );
    return 2;
  }
  const site = resolve(values.site);
  const out = resolve(values.out);
  const jobs = Math.max(1, Math.floor(Number(values.jobs)) || 1);
  const parts = new Set(values.only.split(','));
  const pages = examplePages(site);
  const first = pages
    .flatMap(({ path, examples }) =>
      [...examples]
        .filter(([, runtimes]) => runtimes.includes('node') && runtimes.includes('web'))
        .map(([id]) => ({ path, id })),
    )
    .find(({ id }) => values.example === undefined || id === values.example);
  const address = /data-runner="([^"]+)"/.exec(
    readFileSync(join(site, pages[0]?.path ?? 'index.html'), 'utf8'),
  )?.[1];
  if (first === undefined || address === undefined) {
    console.error(
      'The site has no example that can run. Set "playground.server" and build it again.',
    );
    return 2;
  }
  mkdirSync(out, { recursive: true });
  const server = await serveSite(site, { port: 0 });
  /** The site with a public name. The names of `.test` belong to nobody. */
  const publicOrigin = `http://docs.example.test:${new URL(server.url).port}`;
  const runner = await serveRunner({
    port: Number(new URL(address).port),
    workspace: resolve(values.workspace),
    origins: [publicOrigin],
    maxRuns: jobs + 4,
  });
  const browser = await launchChrome();
  const url = `${server.url}${first.path}`;
  /** Runs a check in a browser context of its own. */
  const inPage = async <T>(check: (page: Page) => Promise<T>): Promise<T> => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    try {
      return await check(await context.newPage());
    } finally {
      await context.close();
    }
  };
  let different: IDifferent[] = [];
  try {
    // Two lanes at the same time: what a reader does and the views, and every example.
    await Promise.all([
      (async () => {
        await Promise.all([
          ...(parts.has('reader') ? [inPage((page) => checkReader(page, url, first.id))] : []),
          ...(parts.has('sandbox') ? [inPage((page) => checkSandbox(page, url, first.id))] : []),
          ...(parts.has('server')
            ? [
                inPage((page) => checkHttp(page, url, first.id)),
                checkPublicSite(publicOrigin, first.path, first.id, new URL(address).host),
              ]
            : []),
        ]);
        if (parts.has('views')) {
          await checkViews(browser, url, first.id, out, Math.min(jobs, 2));
        }
      })(),
      (async () => {
        if (parts.has('examples')) {
          const queue = [...pages].sort((a, b) => b.examples.size - a.examples.size);
          await Promise.all(
            Array.from({ length: jobs }, async () => {
              for (let entry = queue.shift(); entry !== undefined; entry = queue.shift()) {
                const page = entry;
                different.push(...(await inPage((tab) => checkExamples(tab, server.url, page))));
              }
            }),
          );
          different = different.sort((a, b) => a.id.localeCompare(b.id));
          const total = pages
            .flatMap(({ examples }) => [...examples.values()])
            .filter((runtimes) => runtimes.includes('web')).length;
          const blocked = different.filter(({ sandbox }) => sandbox);
          const wrong = different.filter(({ sandbox }) => !sandbox);
          console.log(
            `${total - different.length} of ${total} examples print their expected output on web. The sandbox does not have what ${blocked.length} others need: ${blocked.map(({ id }) => id).join(', ')}`,
          );
          record(
            'every other example prints its expected output on web',
            wrong.length === 0,
            wrong
              .map(({ id, status, output }) => `\n  ${id} (${status}): ${output.slice(0, 160)}`)
              .join(''),
          );
        }
      })(),
    ]);
    await runner.close();
    if (parts.has('server')) {
      await inPage(async (page) => {
        await open(page, url);
        const item = await example(page, first.id);
        await start(item, 'node');
        const { status } = await ended(item);
        record(
          'the page says that there is no runner',
          status === `The runner at ${new URL(address).host} does not answer.`,
          status,
        );
      });
    }
  } finally {
    await browser.close();
    await runner.close();
    await server.close();
  }
  writeFileSync(join(out, 'report.json'), `${JSON.stringify({ failures, different }, null, 2)}\n`);
  console.log(
    failures.length === 0 ? '\nEvery check passes.' : `\n${failures.length} checks fail.`,
  );
  return failures.length === 0 ? 0 : 1;
}

process.exitCode = await main();
