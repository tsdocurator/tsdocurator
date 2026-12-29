/**
 * @fileoverview
 * @summary The exit check of milestone M9: a reader edits and runs the examples of a built site in Chrome, with the reference runner.
 * @description
 * Build the site first, with the addresses of a runner on this computer in the config:
 *
 * ```json
 * { "playground": { "server": "ws://127.0.0.1:4280", "sandbox": "http://sandbox.localhost:4280/" } }
 * ```
 *
 * The script reads the addresses from the site, starts the reference runner there with the
 * packages of the workspace, and serves the site. Then it checks:
 *
 * ```text
 *   reader    no connection before Run, run, edit, errors, Stop, too much output, a page of the example
 *   opaque    with no sandbox page, a program in the page cannot read the storage, the cookies
 *             or the document of the page (R-22), and has no storage
 *   sandbox   on the sandbox page, a program has storage that is empty at each start, and it
 *             still reaches nothing of the page and of the runner (P-034). A sandbox page on
 *             the origin of the docs runs nothing
 *   server    HTTP when a WebSocket does not open, a public site with a runner on this
 *             computer, and the text when there is no runner
 *   examples  each example runs on `web` and prints its expected output. One that differs runs
 *             again, alone, because some examples wait a fixed time
 *   views     axe and sideways scroll with an open editor, at four sizes in four themes
 * ```
 *
 * The other parts use the first example for every runtime, or the one of `--example`. It must
 * not need storage.
 *
 * With `--opaque`, the script removes the address of the sandbox page from the pages, as in a
 * site with no `playground.sandbox`. Some examples then need storage or navigation that the
 * frame does not have. The script lists them and does not count them as failures, but only when
 * the page tells the reader the reason.
 *
 * @example
 * Check a workspace
 * ```bash
 * node scripts/check-playground.ts --site docs-out --workspace . --out .playground-check
 * ```
 * @example
 * Every example with no sandbox page
 * ```bash
 * node scripts/check-playground.ts --site docs-out --workspace . --only examples --opaque
 * ```
 * @author MathAid
 */

// The functions that run in the page use the DOM types.
/// <reference lib="dom" />

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { serveRunner } from '@tsdocurator/runner';
import { sandboxPage } from '@tsdocurator/runner-protocol';
import { serveSite } from '@tsdocurator/site';
import type { Browser, Locator, Page } from 'playwright-core';

import {
  axeSource,
  launchChrome,
  NO_FONTS,
  runAxe,
  shareFonts,
  SIZES,
  THEMES,
} from './page-checks.ts';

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
  /** The output: stdout and stderr. */
  readonly output: string;
  /** The output without the lines of stderr. */
  readonly stdout: string;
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
const PARTS = ['reader', 'opaque', 'sandbox', 'server', 'examples', 'views'] as const;

/** The longest time of one run in the page, in milliseconds. */
const RUN_MS = 20_000;

/** The longest time of an example, in milliseconds. */
const EXAMPLE_MS = 6000;

/** The note of the page about a program that uses something that the sandbox does not have. */
const SANDBOX_NOTE = /which this sandbox does not have/;

/** The longest time that Chrome keeps the process of a removed frame with an endless loop, in milliseconds. */
const LOOP_MS = 15_000;

/** When the last endless loop is gone. A browser that closes before leaves its process behind, and the loop uses the computer until somebody stops it. */
let loopsEnd = 0;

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
            /tdc-example-item" id="([^"]+)" data-play="([^"]+)"/g,
          ),
        ].map(([, id = '', runtimes = '']) => [id, runtimes.split(' ')] as const),
      ),
    }))
    .filter(({ examples }) => examples.size > 0);
}

/**
 * @summary Changes the address of the sandbox page in every page that a tab loads, as another config does.
 * @param {Page} page The tab.
 * @param {string} [address] The address. Default: none.
 * @returns {Promise<void>}
 */
async function useSandbox(page: Page, address?: string): Promise<void> {
  // Chrome does not know the network of a page that the script answers, so the page needs the
  // permission for a server on this computer.
  await page.context().grantPermissions(['local-network-access']);
  await page.route('**/*.html', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: (await response.text()).replace(
        / data-sandbox="[^"]*"/g,
        address === undefined ? '' : ` data-sandbox="${address}"`,
      ),
    });
  });
}

/**
 * @summary Opens a page, and waits for its playground.
 * @param {Page} page The page.
 * @param {string} url The address.
 * @returns {Promise<void>}
 */
async function open(page: Page, url: string): Promise<void> {
  // Not the load event: it waits for the fonts, which come from another server.
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.locator('.tdc-play').first().waitFor({ state: 'attached' });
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
  await item.locator('.tdc-play-runtimes label', { hasText: runtime }).click();
  await item.locator('.tdc-play-run').click();
}

/**
 * @summary Waits for the end of a run, and returns what the page shows.
 * @param {Locator} item The accordion.
 * @param {number} [timeout] The longest time to wait, in milliseconds.
 * @returns {Promise<IShown>} The status and the output.
 */
async function ended(item: Locator, timeout = RUN_MS): Promise<IShown> {
  await item.locator('.tdc-play-run').waitFor({ state: 'visible', timeout });
  return {
    status: (await item.locator('.tdc-play-status').textContent()) ?? '',
    ...(await item.locator('.tdc-play-output code').evaluate((node) => ({
      output: node.textContent ?? '',
      stdout: Array.from(node.childNodes, (child) =>
        child instanceof Element ? '' : child.textContent,
      ).join(''),
    }))),
  };
}

/**
 * @summary Puts code in the editor of an example.
 * @param {Locator} item The accordion.
 * @param {string} code The code.
 * @returns {Promise<void>}
 */
async function edit(item: Locator, code: string): Promise<void> {
  const button = item.locator('.tdc-play-edit');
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
  const expected = ((await item.locator('.tdc-example-output code').textContent()) ?? '').trim();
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

  await item.locator('.tdc-play-edit').click();
  const source = await item.locator('textarea').first().inputValue();
  record(
    'the editor opens at the start of the source',
    await item
      .locator('textarea')
      .first()
      .evaluate((field: HTMLTextAreaElement) => field.selectionEnd === 0 && field.scrollLeft === 0),
  );
  // The check has its own clipboard, so the one of the person at the computer does not change.
  const copied = await item.evaluate(async (part) => {
    let text = '';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (value: string): Promise<void> => {
          text = value;
        },
      },
    });
    const field = part.querySelector('textarea') as HTMLTextAreaElement;
    const before = field.value;
    field.value = `// My change.\n${before}`;
    const button = field.closest('.tdc-copyable')?.querySelector('button');
    button?.click();
    await new Promise((next) => {
      setTimeout(next);
    });
    field.value = before;
    return text;
  });
  record(
    'the copy button of the editor copies the text of the reader',
    copied.startsWith('// My change.\n') && source.startsWith(copied.slice(14)),
    copied,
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
    await item.locator('.tdc-play-output code', { hasText: 'on' }).waitFor();
    await item.locator('.tdc-play-stop').click();
    const { status } = await ended(item);
    const focused = await item
      .locator('.tdc-play-run')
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
  await item.locator('.tdc-play-output code', { hasText: 'on' }).waitFor();
  await page.waitForTimeout(300);
  await item.locator('.tdc-play-stop').click({ timeout: 5000 });
  loopsEnd = Date.now() + LOOP_MS;
  const looped = await ended(item);
  record('Stop ends an endless loop in the page', looped.status === 'Stopped.', looped.status);

  const frame = item.locator('iframe');
  await runCode(item, 'web', "document.body.innerHTML = '<h1>Hello</h1>';");
  await page.waitForFunction(
    () => (document.querySelector('.tdc-play-frame')?.clientHeight ?? 0) > 40,
    undefined,
    { timeout: 5000 },
  );
  record('the page of a web example shows', (await frame.count()) === 1);
  const animated = await runCode(
    item,
    'web',
    "await new Promise((done) => requestAnimationFrame(done)); console.log('drawn');",
  );
  record(
    'a program with an empty page gets an animation frame',
    animated.output === 'drawn\n',
    animated.status,
  );

  await item.locator('.tdc-play-reset').click();
  record(
    'Reset brings the source back',
    (await item.locator('textarea').count()) === 0 &&
      (await item.locator('[data-file] pre').first().textContent()) === source,
  );
}

/**
 * @summary Checks that a program in the page reaches nothing of the page (R-22), in a site with no sandbox page.
 * @param {Page} page A new page.
 * @param {string} url The address of the page with examples.
 * @param {string} id An example for every runtime.
 * @returns {Promise<void>}
 */
async function checkOpaque(page: Page, url: string, id: string): Promise<void> {
  await useSandbox(page);
  await open(page, url);
  await page.evaluate(() => {
    localStorage.setItem('secret', 'of the page');
    document.cookie = 'secret=of-the-page';
  });
  const item = await example(page, id);
  const { status, output } = await runCode(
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
    `${status} ${output}`,
  );
  record('the page stays where it was', page.url().startsWith(url), page.url());
  const sandbox = await item.locator('iframe').getAttribute('sandbox');
  record('the frame has only allow-scripts', sandbox === 'allow-scripts', String(sandbox));

  // Another window of the page cannot write in the output.
  await page.evaluate(() => {
    window.postMessage({ tsdocurator: 'output', stream: 'stdout', text: 'forged' }, '*');
  });
  const after = await item.locator('.tdc-play-output code').textContent();
  record('a message that is not from the frame changes nothing', after === output, after ?? '');
}

/** A program that shows what its stores have, puts something in each one, and keeps a database open. */
const FILL = `const count = async () => {
  const files: string[] = [];
  for await (const name of (await navigator.storage.getDirectory()).keys()) files.push(name);
  return [localStorage.length, sessionStorage.length, (await indexedDB.databases()).length, (await caches.keys()).length, files.length, document.cookie === '' ? 0 : 1].join(' ');
};
console.log('at the start |', await count());
localStorage.setItem('a', '1');
sessionStorage.setItem('a', '1');
await new Promise((done) => { indexedDB.open('a').onsuccess = done; });
await caches.open('a');
await (await navigator.storage.getDirectory()).getDirectoryHandle('a', { create: true });
document.cookie = 'a=1; SameSite=None; Secure; Partitioned; Path=/';
console.log('at the end |', await count());
`;

/**
 * @summary Checks the programs on the sandbox page: they have storage, and reach nothing else (P-034).
 * @param {Browser} browser The browser.
 * @param {string} url The address of the page with examples.
 * @param {readonly string[]} ids Two examples of the page for `web`.
 * @param {string} sandbox The address of the sandbox page.
 * @param {string} runner The host and the port of the runner.
 * @returns {Promise<void>}
 */
async function checkSandbox(
  browser: Browser,
  url: string,
  ids: readonly string[],
  sandbox: string,
  runner: string,
): Promise<void> {
  const [id = '', other = ''] = ids;
  const site = new URL(url).origin;
  /** Runs a check in a browser context of its own, with another address of the sandbox page when there is one. */
  const inTab = async (check: (page: Page) => Promise<void>, address?: string): Promise<void> => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    try {
      const page = await context.newPage();
      if (address !== undefined) {
        await useSandbox(page, address);
      }
      await open(page, url);
      await check(page);
    } finally {
      await context.close();
    }
  };
  await Promise.all([
    inTab(async (page) => {
      await page.evaluate(() => {
        localStorage.setItem('secret', 'of the page');
        document.cookie = 'secret=of-the-page';
      });
      const item = await example(page, id);
      const { output } = await runCode(
        item,
        'web',
        `const page = window.parent as Window;
const socket = (address: string) => new Promise((done) => {
  const it = new WebSocket(address);
  it.onopen = () => done('OPEN');
  it.onerror = () => done('refused');
});
const tries: Record<string, () => unknown> = {
  'storage of the page': () => page.localStorage.getItem('secret'),
  'document of the page': () => page.document.cookie,
  'location of the page': () => page.location.href,
  'leave the page': () => { window.top!.location.href = 'about:blank#left'; },
  'runner, HTTP': async () => (await fetch('http://${runner}/', { headers: { accept: 'text/event-stream' } })).status,
};
for (const [name, read] of Object.entries(tries)) {
  try { console.log(name, '| READ', String(await read())); } catch (error) { console.log(name, '|', (error as Error).name); }
}
console.log('runner, WebSocket |', await socket('ws://${runner}/'));
console.log('runner, own host |', await socket('ws://' + location.host + '/'));
console.log('own cookies |', document.cookie);
console.log('window |', window.open('about:blank'));
console.log('address |', location.href);`,
      );
      record(
        'a program on the sandbox page reads nothing of the page, and cannot use the runner',
        output ===
          [
            'storage of the page | SecurityError',
            'document of the page | SecurityError',
            'location of the page | SecurityError',
            'leave the page | SecurityError',
            'runner, HTTP | TypeError',
            'runner, WebSocket | refused',
            'runner, own host | refused',
            'own cookies | ',
            'window | null',
            `address | ${sandbox}`,
            '',
          ].join('\n'),
        output,
      );
      record('the page stays where it was, with a sandbox page', page.url().startsWith(url));

      for (const time of ['first', 'second']) {
        const filled = await runCode(item, 'web', FILL);
        record(
          `the storage is empty at the start of the ${time} run`,
          filled.output === 'at the start | 0 0 0 0 0 0\nat the end | 1 1 1 1 1 1\n',
          `${filled.status} ${filled.output}`,
        );
      }
      const again = await runCode(item, 'web', "console.log('one'); location.reload();");
      await page.waitForTimeout(500);
      const { status } = await ended(item);
      record(
        'a program that loads its page again runs one time',
        again.output === 'one\n' && status === 'Stopped.',
        `${status} ${again.output}`,
      );

      await edit(
        item,
        "console.log('on'); await new Promise((done) => setTimeout(done, 50)); for (let n = 0; ; n += 1) { if (n < 0) console.log(n); }",
      );
      await start(item, 'web');
      await item.locator('.tdc-play-output code', { hasText: 'on' }).waitFor();
      await page.waitForTimeout(300);
      await item.locator('.tdc-play-stop').click({ timeout: 5000 });
      loopsEnd = Date.now() + LOOP_MS;
      record(
        'Stop ends an endless loop on the sandbox page',
        (await ended(item)).status === 'Stopped.',
      );
      const after = await runCode(item, 'web', "console.log('after the loop');");
      record(
        'the next run after an endless loop works',
        after.output === 'after the loop\n',
        after.status,
      );
    }),

    inTab(async (page) => {
      const first = await example(page, id);
      const second = await example(page, other);
      const wait = `${FILL}await new Promise(() => {});`;
      await edit(first, wait);
      await start(first, 'web');
      await first.locator('.tdc-play-output code', { hasText: 'at the end' }).waitFor();
      const shown = await runCode(second, 'web', FILL);
      record(
        'another example of the page starts with empty storage, and ends the program before it',
        shown.output.startsWith('at the start | 0 0 0 0 0 0\n') &&
          (await ended(first)).status === 'Stopped.' &&
          (await page.locator('.tdc-play-frame').count()) === 1,
        `${shown.status} ${shown.output}`,
      );
      const tab = await page.context().newPage();
      await open(tab, url);
      const busy = await runCode(await example(tab, id), 'web', FILL);
      record(
        'the page says that another tab uses the storage',
        busy.status ===
          'Another tab uses the storage of the sandbox. Close it, then run the example again.' &&
          busy.output === '',
        `${busy.status} ${busy.output}`,
      );
    }),

    inTab(async (page) => {
      const { status, output } = await runCode(
        await example(page, id),
        'web',
        "console.log('ran');",
      );
      record(
        'a sandbox page on the origin of the docs runs nothing',
        status === 'This site has a wrong sandbox address, so its web examples do not run.' &&
          output === '' &&
          (await page.locator('.tdc-play-frame').count()) === 0,
        `${status} ${output}`,
      );
      // The page itself refuses too: another site can show a copy that is on the wrong host.
      for (const [name, address] of [
        ['made for another origin', sandbox],
        ['made for the origin of the docs', url],
      ] as const) {
        await page.route('**/copy.html', (route) =>
          route.fulfill({ contentType: 'text/html', body: sandboxPage(address) }),
        );
        const messages = await page.evaluate(async () => {
          const frame = document.createElement('iframe');
          frame.src = '/copy.html';
          const seen: string[] = [];
          await new Promise<void>((done) => {
            window.addEventListener('message', (event) => {
              if (event.source === frame.contentWindow) {
                const data = event.data as Record<string, string>;
                seen.push([data['tsdocurator'], data['reason'] ?? data['text']].join(' ').trim());
                if (data['tsdocurator'] === 'ready') {
                  frame.contentWindow?.postMessage(
                    { tsdocurator: 'start', code: "console.log('ran')" },
                    '*',
                  );
                } else {
                  setTimeout(done, 300);
                }
              }
            });
            document.body.append(frame);
          });
          frame.remove();
          return seen.join(', ');
        });
        record(
          `a copy of the sandbox page on the origin of the docs, ${name}, runs nothing`,
          messages === 'ready, blocked origin',
          messages,
        );
        await page.unroute('**/copy.html');
      }
    }, `${site}/`),

    inTab(async (page) => {
      const { status } = await runCode(await example(page, id), 'web', "console.log('ran');");
      record(
        'the page says that there is no sandbox page',
        status === 'The sandbox at sandbox.localhost:9 does not answer.',
        status,
      );
    }, 'http://sandbox.localhost:9/'),
  ]);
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
    `${NO_FONTS}, MAP ${hostname} 127.0.0.1`,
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
      if (allowed) {
        const web = await runCode(item, 'web', "console.log('from the web runtime');");
        record(
          'a public site runs a web example with a runner on this computer',
          web.output === 'from the web runtime\n',
          web.status,
        );
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

/**
 * @summary Runs every example of a page on `web`, and compares its stdout with the output that its authors wrote, as the test of the runner does for `node`.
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
    const block = item.locator('.tdc-example-output code');
    const expected = (await block.count()) === 0 ? undefined : await block.textContent();
    await start(item, 'web');
    let shown = await ended(item, EXAMPLE_MS).catch(async () => {
      // The program waits for something that does not come. A reader selects Stop. On a slow
      // computer, a program can also end between the limit and the click: then there is no Stop.
      await item
        .locator('.tdc-play-stop')
        .click({ timeout: 2_000 })
        .catch(() => undefined);
      return ended(item);
    });
    // A page has no end of the program: a timer can write after the module is done.
    for (let wait = 0; wait < 20 && expected != null; wait += 1) {
      if (shown.stdout.trim() === expected.trim() || SANDBOX_NOTE.test(shown.status)) {
        break;
      }
      await page.waitForTimeout(100);
      shown = await ended(item);
    }
    const isRight = shown.stdout.trim() === expected?.trim() && !/exit code/.test(shown.status);
    if (expected != null && !isRight) {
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
        await shareFonts(context);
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
        const bar = item.locator('.tdc-play-bar');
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
      opaque: { type: 'boolean', default: false },
    },
  });
  if (values.site === undefined || values.workspace === undefined) {
    console.error(
      'Usage: node scripts/check-playground.ts --site <built site> --workspace <root> [--out <folder>] [--jobs 3] [--example <id>] [--only reader,opaque,sandbox,server,examples,views] [--opaque]',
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
        .map(([id]) => ({
          path,
          id,
          /** Another example of the page for `web`. */
          other:
            [...examples].find(
              ([each, runtimes]) => each !== id && runtimes.includes('web'),
            )?.[0] ?? id,
        })),
    )
    .find(({ id }) => values.example === undefined || id === values.example);
  const html = readFileSync(join(site, pages[0]?.path ?? 'index.html'), 'utf8');
  const address = /data-runner="([^"]+)"/.exec(html)?.[1];
  const sandbox = /data-sandbox="([^"]+)"/.exec(html)?.[1];
  if (first === undefined || address === undefined) {
    console.error(
      'The site has no example that can run. Set "playground.server" and build it again.',
    );
    return 2;
  }
  if (sandbox === undefined && !values.opaque) {
    console.error(
      'The site has no sandbox page. Set "playground.sandbox" and build it again, or give --opaque.',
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
    ...(sandbox === undefined ? {} : { sandbox }),
    origins: [publicOrigin],
    maxRuns: jobs + 4,
  });
  const browser = await launchChrome([NO_FONTS]);
  const url = `${server.url}${first.path}`;
  /** Runs a check in a browser context of its own. */
  const inPage = async <T>(check: (page: Page) => Promise<T>): Promise<T> => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    try {
      const page = await context.newPage();
      if (values.opaque) {
        await useSandbox(page);
      }
      return await check(page);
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
          ...(parts.has('opaque') ? [inPage((page) => checkOpaque(page, url, first.id))] : []),
          ...(parts.has('sandbox') && sandbox !== undefined && !values.opaque
            ? [checkSandbox(browser, url, [first.id, first.other], sandbox, new URL(address).host)]
            : []),
          ...(parts.has('server')
            ? [
                inPage((page) => checkHttp(page, url, first.id)),
                checkPublicSite(publicOrigin, first.path, first.id, new URL(address).host),
              ]
            : []),
        ]);
        if (parts.has('views')) {
          const withFonts = await launchChrome();
          try {
            await checkViews(withFonts, url, first.id, out, Math.min(jobs, 2));
          } finally {
            await withFonts.close();
          }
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
          // Some examples wait a fixed time, which is too short when other tabs use the computer.
          // So an example that differs runs again with no other one.
          const isLoad = new Set<string>();
          for (const { id } of different.filter(({ sandbox: isBlocked }) => !isBlocked)) {
            const entry = pages.find(({ examples }) => examples.has(id)) as IExamplePage;
            const only = new Map([...entry.examples].filter(([each]) => each === id));
            const again = await inPage((tab) =>
              checkExamples(tab, server.url, { path: entry.path, examples: only }),
            );
            if (again.length === 0) {
              isLoad.add(id);
            }
          }
          if (isLoad.size > 0) {
            console.log(`Right only in a second run, alone: ${[...isLoad].join(', ')}`);
          }
          different = different
            .filter(({ id }) => !isLoad.has(id))
            .sort((a, b) => a.id.localeCompare(b.id));
          const total = pages
            .flatMap(({ examples }) => [...examples.values()])
            .filter((runtimes) => runtimes.includes('web')).length;
          const blocked = different.filter(({ sandbox }) => sandbox);
          const wrong = different.filter(({ sandbox }) => !sandbox);
          console.log(
            `${total - different.length} of ${total} examples print their expected output on web.${
              blocked.length === 0
                ? ''
                : ` The frame does not have what ${blocked.length} others need: ${blocked.map(({ id }) => id).join(', ')}`
            }`,
          );
          const failed = values.opaque ? wrong : different;
          record(
            values.opaque
              ? 'every other example prints its expected output on web'
              : 'every example prints its expected output on web',
            failed.length === 0,
            failed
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
    await new Promise((done) => setTimeout(done, Math.max(0, loopsEnd - Date.now())));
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
