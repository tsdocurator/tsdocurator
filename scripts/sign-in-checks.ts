/**
 * @fileoverview
 * @summary The checks of the sign-in in a real browser, for a static site and for a framework project.
 * @description
 * `check-sign-in.ts` uses the checks on the static site, and `check-apps.ts` on a project of each
 * framework. A reader must see the same thing in all of them.
 *
 * ```text
 *   http://127.0.0.1:A/   the site, as on any static host
 *   http://127.0.0.1:B/   /content/  protectedContent: the protected folder
 *                         /login, /session, /logout   the identity server of the tests
 *
 *   Chrome --> A: "Sign in to read this page" --> B: login --> B: the complete page
 * ```
 * @author MathAid
 */

// The functions that run in the page use the DOM types.
/// <reference lib="dom" />

import { writeFileSync } from 'node:fs';
import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

import { protectedContent } from '@tsdocurator/protected';
import type { BrowserContext, Page } from 'playwright-core';

import { installedPnpmFixture } from '../packages/cli/test/helpers.ts';
import {
  addProtectedParts,
  identityServer,
  PICTURE,
  PASSWORD,
  signInConfig,
} from '../packages/cli/test/sign-in-site.ts';

/**
 * @summary A protected document, with an image and a link to a file.
 * @type {string}
 */
export const PLAN = '1.0.0/en/resources/docs/internal/PLAN.html';

/**
 * @summary A protected symbol.
 * @type {string}
 */
export const SUM = '1.0.0/en/api/@fx/lib-flat/math/sum.html';

/**
 * @summary A public symbol.
 * @type {string}
 */
export const QUEUE = '1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html';

/**
 * @summary Writes the results of the checks.
 */
export interface IReport {
  /** Writes the result of one check. `detail` is what the script saw. */
  readonly record: (name: string, ok: boolean, detail?: unknown) => void;
  /** Checks that two values are the same. */
  readonly same: (name: string, actual: unknown, expected: unknown) => void;
}

/**
 * @summary A site that is built and served.
 */
export interface IServedSite {
  /** The address of the site, with a `/` at its end. */
  readonly url: string;
  /** The folder of the protected pages. */
  readonly closed: string;
  /** Stops the server. */
  readonly close: () => Promise<void>;
}

/**
 * @summary The two servers of the check.
 */
export interface IServers {
  /** The address of the public site. */
  readonly site: string;
  /** The address of the content server. */
  readonly content: string;
  /** Makes the tokens invalid, as after some time. */
  readonly expireTokens: () => void;
  /** Ends every session, as after a long time. */
  readonly endSessions: () => void;
  /** Stops the servers. */
  readonly close: () => Promise<void>;
}

/**
 * @summary Makes the fixture with protected parts, builds and serves its site, and starts the content server.
 * @param {(workspace: string, config: string) => Promise<IServedSite>} make Builds the site of a workspace with a config file, and serves it.
 * @returns {Promise<IServers>} The servers.
 */
export async function startServers(
  make: (workspace: string, config: string) => Promise<IServedSite>,
): Promise<IServers> {
  // The address of the content server is in the site, so the server starts before the build.
  let handle: RequestListener = (_request, response) => response.writeHead(503).end();
  const other = createServer((request, response) => handle(request, response));
  await new Promise<void>((done) => other.listen(0, '127.0.0.1', done));
  const address = `http://127.0.0.1:${(other.address() as AddressInfo).port}/`;
  const fixture = installedPnpmFixture();
  let site: IServedSite;
  try {
    addProtectedParts(fixture.dir, address);
    const config = join(fixture.dir, 'sign-in.config.json');
    writeFileSync(config, JSON.stringify(signInConfig(`${address}content/`)));
    site = await make(fixture.dir, config);
  } catch (error) {
    other.close();
    throw error;
  } finally {
    fixture.remove();
  }
  const { origin } = new URL(site.url);
  const identity = identityServer(() => origin);
  const content = protectedContent({
    folder: site.closed,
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
    endSessions: identity.endSessions,
    close: async () => {
      await site.close();
      other.closeAllConnections();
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
export async function signIn(page: Page, name: string, password = PASSWORD): Promise<void> {
  await page.context().route(PICTURE, (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" width="72" height="72"><path fill="#8250df" d="M0 0h8v8H0z"/><path fill="#fff" d="M2 2h1v1H2zM5 2h1v1H5zM2 5h4v1H2z"/></svg>',
    }),
  );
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
export async function complete(page: Page): Promise<void> {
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
 * @summary Waits until the first heading of the page has a text. An app changes the page with no load of the document.
 * @param {Page} page The page.
 * @param {string} text The text.
 * @returns {Promise<void>}
 */
async function heading(page: Page, text: string): Promise<void> {
  await page.locator('h1', { hasText: text }).first().waitFor();
}

/**
 * @summary Checks the way of a reader: a locked page, a wrong password, the complete page, other pages, the search and the log-out.
 * @param {BrowserContext} context A new context.
 * @param {IServers} servers The servers.
 * @param {IReport} report Gets the results.
 * @returns {Promise<void>}
 */
export async function checkReader(
  context: BrowserContext,
  servers: IServers,
  { record, same }: IReport,
): Promise<void> {
  const page = await context.newPage();
  const errors = errorsOf(page);
  const asked: string[] = [];
  const asksPicture: Record<string, string>[] = [];
  page.on('request', (request) => {
    if (request.url().startsWith(servers.content)) {
      asked.push(request.url().slice(servers.content.length));
    } else if (request.url() === PICTURE) {
      asksPicture.push(request.headers());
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
  const picture = page.locator('.tdc-account > summary > img');
  await picture.waitFor();
  same(
    'the picture of the reader takes the place of the icon, and its server does not learn the page',
    [
      await picture.getAttribute('src'),
      await page.locator('.tdc-account > summary > .tdc-icon').count(),
      asksPicture.map((headers) => headers['referer'] ?? 'none'),
    ],
    [PICTURE, 0, ['none']],
  );
  same(
    'an image that needs the token shows',
    await page
      .locator('main img[src^="blob:"]')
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
  await heading(page, 'angle');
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
  await heading(page, 'angle');
  await complete(page);
  record('the Back button shows the protected page again', page.url().includes('lib-flat'));

  servers.expireTokens();
  await page.locator('.tdc-brand').click();
  await heading(page, 'Fast queues');
  await complete(page);
  same(
    'the session gives a new token',
    await page.locator('h1').first().textContent(),
    'Fast queues',
  );
  same(
    'no error in the console, except the token that is not good any more',
    errors.filter((error) => !(/ 401 /.test(error) && error.includes(servers.content))),
    [],
  );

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

  await signIn(page, 'ada');
  await heading(page, 'angle');
  await complete(page);
  servers.expireTokens();
  servers.endSessions();
  await page.locator('.tdc-bar a, #tdc-nav a', { hasText: 'math' }).first().click();
  await page.locator('.tdc-sign-in-open:visible').waitFor();
  same(
    'after the end of the session, the next protected page asks for a new sign-in',
    [
      await page.locator('h1').textContent(),
      await page.locator('.tdc-account:visible').count(),
      await page.evaluate(() => localStorage.getItem('tdc:signed-in')),
    ],
    ['Sign in to read this page', 0, null],
  );
}

/**
 * @summary Checks the answers of the content server that are not the page: a reader without the right, and a server that does not answer.
 * @param {BrowserContext} context A new context.
 * @param {IServers} servers The servers.
 * @param {IReport} report Gets the results.
 * @returns {Promise<void>}
 */
export async function checkProblems(
  context: BrowserContext,
  servers: IServers,
  { record, same }: IReport,
): Promise<void> {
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
  await context.route(PICTURE, (route) => route.abort());
  const failed = page.waitForEvent('requestfailed', (request) => request.url() === PICTURE);
  await page.reload();
  await complete(page);
  await failed;
  same(
    'a picture that does not load leaves the icon',
    [
      await page.locator('.tdc-account > summary > .tdc-icon').count(),
      await page.locator('.tdc-account img').count(),
    ],
    [1, 0],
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
