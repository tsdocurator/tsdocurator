/**
 * @fileoverview
 * @summary Checks the sign-in of a site in a real browser: the protected pages, the session, the search and the log-out (M10.3).
 * @description
 * The script builds the pnpm fixture with protected parts, and starts two servers:
 *
 * ```text
 *   http://127.0.0.1:A/   serveSite: the public folder, as on any static host
 *   http://127.0.0.1:B/   /content/  protectedContent: the protected folder
 *                         /login, /session, /logout   the identity server of the tests
 *
 *   Chrome --> A: "Sign in to read this page" --> B: login --> B: the complete page
 * ```
 *
 * It also looks at the views (the locked page, the dialog, the complete page and the landing
 * page) at every size in every theme, with axe.
 *
 * ```bash
 * node scripts/check-sign-in.ts --out .sign-in-check
 * ```
 *
 * The exit code is 1 when a check fails.
 * @author MathAid
 */

// The functions that run in the page use the DOM types.
/// <reference lib="dom" />

import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { protectedContent } from '@tsdocurator/protected';
import { serveSite } from '@tsdocurator/site';
import type { Browser, BrowserContext, Page } from 'playwright-core';

import { run } from '../packages/cli/src/index.ts';
import { installedPnpmFixture, TYPESCRIPT_FROM } from '../packages/cli/test/helpers.ts';
import {
  addProtectedParts,
  identityServer,
  PASSWORD,
  signInConfig,
} from '../packages/cli/test/sign-in-site.ts';
import { axeSource, launchChrome, NO_FONTS, runAxe, SIZES, THEMES } from './page-checks.ts';

/** A protected document, with an image and a link to a file. */
const PLAN = '1.0.0/en/resources/docs/internal/PLAN.html';

/** A protected symbol. */
const SUM = '1.0.0/en/api/@fx/lib-flat/math/sum.html';

/** A public symbol. */
const QUEUE = '1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html';

/** The checks that failed. */
const failures: string[] = [];

/**
 * @summary Writes the result of one check.
 * @param {string} name The check.
 * @param {boolean} ok `true` when it passes.
 * @param {unknown} [detail] What the script saw.
 * @returns {void}
 */
function record(name: string, ok: boolean, detail: unknown = ''): void {
  console.log(
    `${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${JSON.stringify(detail).slice(0, 600)}`}`,
  );
  if (!ok) {
    failures.push(name);
  }
}

/**
 * @summary Checks that two values are the same.
 * @param {string} name The check.
 * @param {unknown} actual The value of the page.
 * @param {unknown} expected The right value.
 * @returns {void}
 */
function same(name: string, actual: unknown, expected: unknown): void {
  record(name, JSON.stringify(actual) === JSON.stringify(expected), { actual, expected });
}

/**
 * @summary The two servers of the check.
 */
interface IServers {
  /** The address of the public site. */
  readonly site: string;
  /** The address of the content server. */
  readonly content: string;
  /** Makes the tokens invalid, as after some time. */
  readonly expireTokens: () => void;
  /** Stops the servers. */
  readonly close: () => Promise<void>;
}

/**
 * @summary Builds the site, and starts the two servers.
 * @param {string} out The folder of the check.
 * @returns {Promise<IServers>} The servers.
 */
async function startServers(out: string): Promise<IServers> {
  const folder = join(out, 'site');
  // The address of the content server is in the site, so the server starts before the build.
  let handle: RequestListener = (_request, response) => response.writeHead(503).end();
  const other = createServer((request, response) => handle(request, response));
  await new Promise<void>((done) => other.listen(0, '127.0.0.1', done));
  const address = `http://127.0.0.1:${(other.address() as AddressInfo).port}/`;
  const fixture = installedPnpmFixture();
  try {
    addProtectedParts(fixture.dir, address);
    const config = join(fixture.dir, 'sign-in.config.json');
    writeFileSync(config, JSON.stringify(signInConfig(`${address}content/`)));
    const code = await run(
      [
        'build',
        fixture.dir,
        ...['--config', config, '--out', folder, '--workers', '0'],
        ...['--typescript', join(TYPESCRIPT_FROM, 'node_modules', 'typescript')],
      ],
      { stdout: process.stdout, stderr: process.stderr },
    );
    if (code !== 0) {
      throw new Error('The build failed.');
    }
  } finally {
    fixture.remove();
  }
  const site = await serveSite(folder, { port: 0 });
  const origin = new URL(site.url).origin;
  const identity = identityServer(() => origin);
  const content = protectedContent({
    folder: `${folder}-protected`,
    prefix: '/content/',
    origins: [origin],
    verify: identity.verify,
    allow: (reader, path) => reader === 'ada' || !path.includes('/internal/'),
  });
  handle = (request, response) =>
    request.url?.startsWith('/content/') === true
      ? void content(request, response)
      : identity.handle(request, response);
  return {
    site: site.url,
    content: `${address}content/`,
    expireTokens: identity.expireTokens,
    close: async () => {
      await site.close();
      await new Promise((done) => other.close(done));
    },
  };
}

/**
 * @summary Signs in with the dialog.
 * @param {Page} page A page with a sign-in button.
 * @param {string} name The name of the reader.
 * @param {string} [password] The password.
 * @returns {Promise<void>}
 */
async function signIn(page: Page, name: string, password = PASSWORD): Promise<void> {
  if (!(await page.locator('.tdc-dialog').isVisible())) {
    await page.locator('.tdc-sign-in-open:visible, .tdc-sign-in:visible').first().click();
  }
  await page.locator('#tdc-username').fill(name);
  await page.locator('#tdc-password').fill(password);
  await page.locator('.tdc-dialog button[type="submit"]').click();
}

/**
 * @summary Waits for the complete page.
 * @param {Page} page The page.
 * @returns {Promise<void>}
 */
async function complete(page: Page): Promise<void> {
  await page.locator('html[data-complete] .tdc-account:not([hidden])').waitFor();
}

/**
 * @summary Returns the names that a search finds.
 * @param {Page} page The page.
 * @param {string} text The text.
 * @returns {Promise<string[]>} The names.
 */
async function search(page: Page, text: string): Promise<string[]> {
  await page.locator('#tdc-search-input').fill(text);
  await page.waitForFunction(
    () => (document.getElementById('tdc-search-status')?.textContent ?? '') !== '',
  );
  return page.locator('.tdc-search-list .tdc-search-name').allTextContents();
}

/**
 * @summary Keeps the errors of the console of a page.
 * @param {Page} page The page.
 * @returns {string[]} The errors, which grow.
 */
function errorsOf(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    const { url } = message.location();
    if (
      message.type() === 'error' &&
      !/\/favicon\.ico$|^https:\/\/fonts\.(?:googleapis|gstatic)\.com\//.test(url)
    ) {
      errors.push(`${message.text()} ${url}`);
    }
  });
  return errors;
}

/**
 * @summary Checks the way of a reader: a locked page, a wrong password, the complete page, other pages, the search and the log-out.
 * @param {BrowserContext} context A new context.
 * @param {IServers} servers The servers.
 * @returns {Promise<void>}
 */
async function checkReader(context: BrowserContext, servers: IServers): Promise<void> {
  const page = await context.newPage();
  const errors = errorsOf(page);
  const asked: string[] = [];
  page.on('request', (request) => {
    if (request.url().startsWith(servers.content)) {
      asked.push(request.url().slice(servers.content.length));
    }
  });
  await page.goto(`${servers.site}${PLAN}#steps`);
  await page.locator('.tdc-sign-in-open:visible').waitFor();
  same(
    'a locked page asks for a sign-in, and has no name of the page',
    [await page.title(), await page.locator('h1').textContent()],
    ['Sign in to read this page · Queues', 'Sign in to read this page'],
  );
  same('a reader with no session asks the content server for nothing', asked, []);
  same('the public search does not find a protected name', await search(page, 'toDegrees'), []);
  await page.keyboard.press('Escape');

  await signIn(page, 'ada', 'wrong');
  const problem = page.locator('.tdc-dialog-problem');
  await page.waitForFunction(
    () => (document.querySelector('.tdc-dialog-problem')?.textContent ?? '') !== '',
  );
  record(
    'a wrong password shows a message in the dialog',
    ((await problem.textContent()) ?? '').startsWith('The sign-in did not work.'),
    await problem.textContent(),
  );
  // Chrome writes the 401 of the identity server to the console. It is the point of this step.
  const refused = errors.splice(0);
  record(
    'the only error of the console is the 401 of the identity server',
    refused.length === 1 && /401.*\/login$/.test(refused[0] ?? ''),
    refused,
  );

  await signIn(page, 'ada');
  await complete(page);
  same(
    'after the sign-in, the page has its title and its text',
    [
      await page.title(),
      await page.locator('h1').textContent(),
      ((await page.locator('main').textContent()) ?? '').includes('Zanzibar'),
    ],
    ['The plan of the year · Queues', 'The plan of the year', true],
  );
  same('the address stays', page.url(), `${servers.site}${PLAN}#steps`);
  same(
    'an image that needs the token shows',
    await page
      .locator('main img')
      .first()
      .evaluate(async (image: HTMLImageElement) => {
        await image.decode();
        return image.src.startsWith('blob:') && image.naturalWidth > 0;
      }),
    true,
  );
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('main a', { hasText: 'budget' }).click(),
  ]);
  same('a link to a protected file downloads it', download.suggestedFilename(), 'budget.csv');
  record(
    'localStorage has only a mark of the session',
    (await page.evaluate(() => localStorage.getItem('tdc:signed-in'))) === 'yes' &&
      !(await page.evaluate(() => JSON.stringify({ ...localStorage }))).includes('accessToken'),
  );
  same('the complete search finds the protected name', await search(page, 'toDegrees'), [
    'angle.toDegrees',
  ]);

  await page.locator('.tdc-search-list a').first().click();
  await complete(page);
  record(
    'a click goes to another protected page, with the session',
    decodeURIComponent(page.url()).includes('lib-flat') &&
      ((await page.locator('h1').textContent()) ?? '').includes('angle'),
    page.url(),
  );
  same(
    'its sidebar has the module tree of the protected package',
    await page.evaluate(() => document.querySelectorAll('#tdc-tree a').length > 0),
    true,
  );
  await page.goto(`${servers.site}${QUEUE}`);
  await complete(page);
  record(
    'a public page lists the protected package for the reader',
    (await page.locator('.tdc-packages .tdc-more-list').textContent())?.includes('@fx/lib-flat') ===
      true,
  );
  await page.locator('html[data-enhanced]').waitFor();
  record('the enhanced layer starts again on the complete page', true);
  await page.goBack();
  await complete(page);
  record('the Back button shows the protected page again', page.url().includes('lib-flat'));

  servers.expireTokens();
  await page.locator('.tdc-brand').click();
  await complete(page);
  same(
    'the session gives a new token',
    await page.locator('h1').first().textContent(),
    'Fast queues',
  );
  same('no error in the console', errors, []);

  const second = await context.newPage();
  await second.goto(`${servers.site}${SUM}`);
  await complete(second);
  await page.locator('.tdc-account > summary').click();
  await page.locator('.tdc-log-out').click();
  await page.locator('.tdc-sign-in:visible').waitFor();
  await second.locator('.tdc-sign-in-open:visible').waitFor();
  record('a log-out in one tab locks the page of the other tab', true);
  await page.goBack();
  await page.locator('.tdc-sign-in-open:visible').waitFor();
  same(
    'after the log-out, the Back button shows no protected page',
    await page.locator('h1').textContent(),
    'Sign in to read this page',
  );
}

/**
 * @summary Checks the answers of the content server that are not the page: a reader without the right, and a server that does not answer.
 * @param {BrowserContext} context A new context.
 * @param {IServers} servers The servers.
 * @returns {Promise<void>}
 */
async function checkProblems(context: BrowserContext, servers: IServers): Promise<void> {
  const page = await context.newPage();
  await page.goto(`${servers.site}${PLAN}`);
  await signIn(page, 'guest');
  const status = page.locator('.tdc-sign-in-status');
  await status.filter({ hasText: 'cannot read' }).waitFor();
  record('a reader without the right gets a message, and no page', true);
  await page.goto(`${servers.site}${SUM}`);
  await complete(page);
  record(
    'the same reader can read the other protected pages',
    ((await page.locator('main').textContent()) ?? '').includes('The numbers to add'),
  );
  await context.route(`${servers.content}**`, (route) => route.abort());
  await page.goto(`${servers.site}${SUM}`);
  await status.filter({ hasText: 'does not answer' }).waitFor();
  record('a content server that does not answer gives a message', true);
  await page.goto(`${servers.site}${QUEUE}`);
  await page.locator('html[data-enhanced]').waitFor();
  record(
    'and the public pages still work',
    ((await page.locator('h1').textContent()) ?? '').includes('PriorityQueue'),
  );
}

/**
 * @summary Checks the locked page in a browser with no script.
 * @param {Browser} browser The browser.
 * @param {IServers} servers The servers.
 * @returns {Promise<void>}
 */
async function checkNoScript(browser: Browser, servers: IServers): Promise<void> {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${servers.site}${PLAN}`);
  same(
    'no script: the page says that the sign-in needs JavaScript, and shows no button',
    [
      ((await page.locator('main').innerText()) ?? '').includes('The sign-in needs JavaScript.'),
      await page.locator('.tdc-sign-in-open:visible, .tdc-sign-in:visible').count(),
    ],
    [true, 0],
  );
  await context.close();
}

/**
 * @summary Checks the views at every size in one theme, with axe.
 * @param {Browser} browser The browser.
 * @param {IServers} servers The servers.
 * @param {(typeof THEMES)[number]} theme The theme.
 * @param {string} out The folder of the pictures.
 * @returns {Promise<void>}
 */
async function checkViews(
  browser: Browser,
  servers: IServers,
  theme: (typeof THEMES)[number],
  out: string,
): Promise<void> {
  const axe = axeSource();
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  await context.addInitScript(
    ({ colorScheme, contrast }) => {
      localStorage.setItem('platform:theme', JSON.stringify({ colorScheme, contrast }));
    },
    { colorScheme: theme.colorScheme, contrast: theme.contrast },
  );
  context.setDefaultTimeout(10_000);
  const page = await context.newPage();
  const look = async (view: string): Promise<void> => {
    for (const size of SIZES) {
      await page.setViewportSize({ width: size.width, height: size.height });
      const violations = await runAxe(page, axe);
      const layout = await page.evaluate(() => {
        const root = document.documentElement;
        const dialog = document.querySelector('dialog[open]')?.getBoundingClientRect();
        return {
          wide: root.scrollWidth - root.clientWidth,
          outside: dialog !== undefined && (dialog.left < 0 || dialog.right > root.clientWidth),
        };
      });
      const name = `${view} ${size.name} ${theme.name}`;
      record(name, violations.length === 0 && layout.wide <= 0 && !layout.outside, {
        violations,
        ...layout,
      });
      await page.screenshot({ path: join(out, `${name.replaceAll(' ', '-')}.png`) });
    }
  };
  await page.goto(`${servers.site}1.0.0/fr/index.html`);
  await page.locator('html[data-enhanced]').waitFor();
  await look('landing');
  await page.goto(`${servers.site}${PLAN}`);
  await page.locator('html[data-enhanced]').waitFor();
  await look('locked');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('.tdc-sign-in-open').click();
  await look('dialog');
  // A watch has no room for the account in the header.
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, 'ada');
  await complete(page);
  await page.locator('html[data-enhanced]').waitFor();
  await look('complete');
  await context.close();
}

/**
 * @summary Runs the check.
 * @returns {Promise<number>} The exit code.
 */
async function main(): Promise<number> {
  const { values } = parseArgs({
    options: { out: { type: 'string', default: '.sign-in-check' } },
  });
  const out = resolve(values.out);
  mkdirSync(out, { recursive: true });
  const servers = await startServers(out);
  const browser = await launchChrome([NO_FONTS]);
  const inContext = async (
    name: string,
    check: (context: BrowserContext, servers: IServers) => Promise<void>,
  ): Promise<void> => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    context.setDefaultTimeout(10_000);
    try {
      await check(context, servers);
    } catch (error) {
      record(name, false, (error as Error).message);
    } finally {
      await context.close();
    }
  };
  try {
    // The first check makes every token invalid, so the others come after it.
    await inContext('the way of a reader', checkReader);
    await Promise.all([
      inContext('the problems', checkProblems),
      checkNoScript(browser, servers),
      ...THEMES.map((theme) =>
        checkViews(browser, servers, theme, out).catch((error: unknown) =>
          record(`the views, ${theme.name}`, false, (error as Error).message),
        ),
      ),
    ]);
  } finally {
    await browser.close();
    await servers.close();
  }
  writeFileSync(join(out, 'report.json'), `${JSON.stringify({ failures }, null, 2)}\n`);
  console.log(
    failures.length === 0 ? '\nEvery check passes.' : `\n${failures.length} checks fail.`,
  );
  return failures.length === 0 ? 0 : 1;
}

process.exitCode = await main();
