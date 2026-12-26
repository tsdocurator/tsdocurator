/**
 * @fileoverview
 * @summary The exit check of milestone M10.1: two versions of a site, built one after the other, list each other in Chrome, over HTTP and from `file://`.
 * @description
 * The script builds the pnpm fixture as `packages/cli/test/versioned-site.ts` says: the
 * versions `1.0.0` and `1.1.0`, and the channel `canary`. Then it checks:
 *
 * ```text
 *   files   the build of 1.1.0 changes nothing in the folder 1.0.0
 *   picker  over HTTP and from file://: the list, the same page, the section, the language,
 *           the nearest page of a page that moved or is gone, the banner, the keyboard
 *   links   the redirects of `latest`, of the root and of a channel, and a page with no script
 *   since   the filter of the index
 *   views   axe and sideways scroll with an open menu, at four sizes in four themes, and in Arabic
 * ```
 *
 * @example
 * Build the versions, and check them
 * ```bash
 * node scripts/check-versions.ts --out .versions-check
 * ```
 * @example
 * Check a site that the script built before
 * ```bash
 * node scripts/check-versions.ts --out .versions-check --keep
 * ```
 * @author MathAid
 */

// The functions that run in the page use the DOM types.
/// <reference lib="dom" />

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { serveSite, writeSite } from '@altjsdoc/site';
import type { Browser, Page } from 'playwright-core';

import { buildVersionedSite } from '../packages/cli/test/versioned-site.ts';
import { axeSource, launchChrome, NO_FONTS, runAxe, SIZES, THEMES } from './page-checks.ts';

/** The page of a symbol that both versions have. */
const QUEUE = 'api/@fx/lib-barrels/PriorityQueue.html';

/** The page of a symbol that is in another package in 1.1.0. */
const MOVED = 'api/@fx/lib-barrels/limit.html';

/** The new page of {@linkcode MOVED}. */
const MOVED_TO = 'api/@fx/lib-flat/math/limit.html';

/** The page of a symbol that 1.1.0 does not have. */
const GONE = 'api/@fx/lib-barrels/RingBuffer.html';

/** The checks that failed. */
const failures: string[] = [];

/**
 * @summary Records the result of a check, and prints it.
 * @param {string} name The name of the check.
 * @param {boolean} ok Whether it passed.
 * @param {unknown} [detail] What the page showed.
 * @returns {void}
 */
function record(name: string, ok: boolean, detail: unknown = ''): void {
  console.log(
    `${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${JSON.stringify(detail).slice(0, 400)}`}`,
  );
  if (!ok) {
    failures.push(name);
  }
}

/**
 * @summary Compares a value with the expected value, and records the result.
 * @param {string} name The name of the check.
 * @param {unknown} actual The value.
 * @param {unknown} expected The expected value.
 * @returns {void}
 */
function same(name: string, actual: unknown, expected: unknown): void {
  record(name, JSON.stringify(actual) === JSON.stringify(expected), { actual, expected });
}

/**
 * @summary Returns the address of a page in the site, with no `%40` for `@`.
 * @param {Page} page The page.
 * @param {string} base The address of the site.
 * @returns {string} The path, the query and the fragment.
 */
function placeOf(page: Page, base: string): string {
  return decodeURIComponent(page.url()).slice(decodeURIComponent(base).length);
}

/**
 * @summary Opens the menu of the versions.
 * @param {Page} page The page.
 * @returns {Promise<void>}
 */
async function openMenu(page: Page): Promise<void> {
  await page.locator('button.ajd-version').click();
  await page.locator('#ajd-version-menu').waitFor({ state: 'visible' });
}

/**
 * @summary Selects a version in the menu, and waits for its page.
 * @param {Page} page The page.
 * @param {string} folder The folder of the version.
 * @returns {Promise<void>}
 */
async function pick(page: Page, folder: string): Promise<void> {
  await openMenu(page);
  await page
    .locator('#ajd-version-menu .ajd-version-list a', {
      has: page.locator('.ajd-version-label', { hasText: new RegExp(`^${folder}( |$)`) }),
    })
    .click();
  await page.waitForFunction(
    (name) => document.documentElement.getAttribute('data-version') === name,
    folder,
  );
  await page.locator('button.ajd-version').waitFor({ state: 'attached' });
}

/**
 * @summary Checks the picker, the banner and the redirects from one kind of address.
 * @param {Page} page A new page.
 * @param {string} name `http` or `file`.
 * @param {string} base The address of the site, with `/` at its end.
 * @returns {Promise<void>}
 */
async function checkPicker(page: Page, name: string, base: string): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    // Chrome asks each site for this icon once. The site has none. The fonts are off (NO_FONTS).
    const isExpected = /\/favicon\.ico$|^https:\/\/fonts\.(?:googleapis|gstatic)\.com\//.test(
      message.location().url,
    );
    if (message.type() === 'error' && !isExpected) {
      errors.push(`${message.text()} ${message.location().url}`);
    }
  });
  await page.goto(`${base}1.0.0/fr/${QUEUE}#peek`);
  await openMenu(page);
  const menu = page.locator('#ajd-version-menu');
  const groups = await menu.evaluate((node) =>
    [...node.querySelectorAll('.ajd-version-group')].map((title) => [
      title.textContent,
      ...[...(title.nextElementSibling?.querySelectorAll('.ajd-version-label') ?? [])].map(
        (label) => label.textContent,
      ),
    ]),
  );
  same(`${name}: a page of the old version lists the version that came after it`, groups, [
    ['Versions stables', '1.1.0', '1.0.0'],
    ['Canaux', 'canary (1.1.0-dev)'],
  ]);
  same(
    `${name}: the menu marks the version of the page`,
    await menu.locator('a[aria-current] .ajd-version-label').allTextContents(),
    ['1.0.0'],
  );
  await page.keyboard.press('Escape');
  await menu.waitFor({ state: 'hidden' });
  // The browser sends the event of the menu after it hides the menu.
  await page.waitForFunction(() =>
    document.activeElement?.matches('button.ajd-version[aria-expanded="false"]'),
  );
  record(`${name}: Escape closes the menu, and the focus is on its button`, true);
  const banner = page.locator('.ajd-version-notice');
  record(
    `${name}: the page of the old version has a banner`,
    ((await banner.textContent()) ?? '').includes('1.1.0'),
    await banner.textContent(),
  );
  await page.waitForFunction(() =>
    document.querySelector('link[rel="canonical"]')?.getAttribute('href')?.includes('/1.1.0/'),
  );
  same(
    `${name}: its canonical address is the same page of the newest release`,
    decodeURIComponent(
      (await page.locator('link[rel="canonical"]').getAttribute('href')) ?? '',
    ).slice(decodeURIComponent(base).length),
    `1.1.0/fr/${QUEUE}`,
  );

  await pick(page, '1.1.0');
  same(
    `${name}: the picker keeps the page, the language and the section`,
    placeOf(page, base),
    `1.1.0/fr/${QUEUE}#peek`,
  );
  same(
    `${name}: the newest release has no banner`,
    await page.locator('.ajd-version-notice').count(),
    0,
  );
  await pick(page, '1.0.0');
  same(`${name}: and back to the old version`, placeOf(page, base), `1.0.0/fr/${QUEUE}#peek`);
  await pick(page, 'canary');
  same(
    `${name}: a version with no French goes to its source language`,
    placeOf(page, base),
    `canary/en/${QUEUE}#peek`,
  );

  for (const [from, to, what] of [
    [MOVED, MOVED_TO, 'a symbol that moved'],
    [GONE, 'api/@fx/lib-barrels/index.html', 'the module of a symbol that is gone'],
  ] as const) {
    await page.goto(`${base}1.0.0/en/${from}`);
    await pick(page, '1.1.0');
    const note = page.locator('.ajd-missing-notice');
    await note.waitFor();
    same(`${name}: the picker finds ${what}`, placeOf(page, base), `1.1.0/en/${to}`);
    const wanted = from.replace(/^api\/|\.html$/g, '');
    record(
      `${name}: the page says that ${wanted} is not in this version`,
      ((await note.textContent()) ?? '').includes(wanted),
      await note.textContent(),
    );
    await page.goto(`${base}latest/en/${from}`);
    await note.waitFor();
    same(`${name}: latest/ finds ${what}`, placeOf(page, base), `1.1.0/en/${to}`);
  }

  await page.goto(`${base}latest/fr/${QUEUE}#peek`);
  await page.waitForURL(/1\.1\.0/);
  same(
    `${name}: latest/ keeps the page, the language and the section`,
    placeOf(page, base),
    `1.1.0/fr/${QUEUE}#peek`,
  );
  await page.goto(`${base}canary/en/${MOVED}`);
  await page.waitForURL(/lib-flat/);
  same(
    `${name}: a channel redirects a page that its last build moved`,
    placeOf(page, base),
    `canary/en/${MOVED_TO}`,
  );

  await page.goto(`${base}1.0.0/en/index.html`);
  await page.locator('.ajd-version-notice .ajd-banner-close').click();
  await page.reload();
  await page.locator('button.ajd-version').waitFor();
  same(
    `${name}: a closed banner stays closed`,
    await page.locator('.ajd-version-notice').count(),
    0,
  );
  same(`${name}: the console has no error`, errors, []);
}

/**
 * @summary Checks the pages in a browser with no JavaScript, and the page of the list.
 * @param {Browser} browser The browser.
 * @param {string} base The address of the site.
 * @returns {Promise<void>}
 */
async function checkNoScript(browser: Browser, base: string): Promise<void> {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${base}1.0.0/fr/${QUEUE}`);
  await page.locator('a.ajd-version').click();
  await page.waitForURL(/versions/);
  same('no script: the version is a link to the list', placeOf(page, base), 'versions.fr.html');
  const names = await page.locator('main a bdi').allTextContents();
  same('no script: the list has every version', names, ['1.1.0', 'canary (1.1.0-dev)', '1.0.0']);
  await page.locator('main a', { hasText: '1.1.0' }).first().click();
  await page.waitForURL(/1\.1\.0/);
  same(
    'no script: a link of the list opens the version',
    placeOf(page, base),
    '1.1.0/fr/index.html',
  );
  await page.goto(`${base}latest/en/${MOVED}`);
  await page.waitForURL(/lib-flat/);
  record('no script: the redirects work', placeOf(page, base).startsWith(`1.1.0/en/${MOVED_TO}`));
  await context.close();
}

/**
 * @summary Checks the filter of the index by `@since`.
 * @param {Page} page A new page.
 * @param {string} base The address of the site.
 * @returns {Promise<void>}
 */
async function checkSince(page: Page, base: string): Promise<void> {
  await page.goto(`${base}1.1.0/en/index-all.html`);
  const shown = (): Promise<string[]> =>
    page.evaluate(() =>
      [...document.querySelectorAll('.ajd-entries dt')]
        .filter((entry) => (entry as HTMLElement).checkVisibility())
        .map((entry) => entry.querySelector('code')?.textContent ?? ''),
    );
  const all = await shown();
  await page.locator('#ajd-since').selectOption({ label: '1.1.0' });
  const later = await shown();
  record(
    `since: "1.1.0" shows ${later.length} of ${all.length} names, the new ones and no older one`,
    later.includes('limit') &&
      later.some((name) => name.startsWith('Square')) &&
      !later.includes('PriorityQueue') &&
      later.length < all.length,
    later,
  );
  record(
    'since: a letter with no name is hidden',
    await page.evaluate(() =>
      [...document.querySelectorAll('section[id^="letter-"]')].every(
        (section) =>
          (section as HTMLElement).checkVisibility() ===
          [...section.querySelectorAll('dt')].some((entry) => !entry.hidden),
      ),
    ),
  );
  await page.locator('#ajd-since').selectOption('0');
  same('since: "Any version" shows every name again', (await shown()).length, all.length);
}

/**
 * @summary Checks one page with an open menu, at every size in every theme.
 * @param {Browser} browser The browser.
 * @param {string} name The name of the view.
 * @param {string} url The address.
 * @param {string} out The folder of the pictures.
 * @returns {Promise<void>}
 */
async function checkViews(browser: Browser, name: string, url: string, out: string): Promise<void> {
  const axe = axeSource();
  await Promise.all(
    THEMES.map(async (theme) => {
      const context = await browser.newContext({ reducedMotion: 'reduce' });
      await context.addInitScript(
        ({ colorScheme, contrast }) => {
          localStorage.setItem('platform:theme', JSON.stringify({ colorScheme, contrast }));
        },
        { colorScheme: theme.colorScheme, contrast: theme.contrast },
      );
      context.setDefaultTimeout(5000);
      const page = await context.newPage();
      for (const size of SIZES) {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto(url);
        const button = page.locator('button.ajd-version');
        if (await page.locator('main.ajd-main').count()) {
          await button.or(page.locator('h1')).first().waitFor({ state: 'attached' });
        }
        const open = await button.isVisible();
        const view = `${name} ${size.name} ${theme.name}`;
        if (open) {
          try {
            await openMenu(page);
          } catch (error) {
            record(`${view}: the menu opens`, false, (error as Error).message);
          }
        }
        const violations = await runAxe(page, axe);
        const layout = await page.evaluate(() => {
          const menu = document.querySelector('#ajd-version-menu:popover-open');
          const box = menu?.getBoundingClientRect();
          const root = document.documentElement;
          return {
            wide: root.scrollWidth - root.clientWidth,
            outside:
              box !== undefined &&
              (box.left < 0 || box.right > root.clientWidth || box.bottom > window.innerHeight),
          };
        });
        record(
          `${view}${open ? ', menu open' : ''}`,
          violations.length === 0 && layout.wide <= 0 && !layout.outside,
          { violations, ...layout },
        );
        await page.screenshot({ path: join(out, `${view.replaceAll(' ', '-')}.png`) });
      }
      await context.close();
    }),
  );
}

/**
 * @summary Runs the check.
 * @returns {Promise<number>} The exit code.
 */
async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      out: { type: 'string', default: '.versions-check' },
      keep: { type: 'boolean', default: false },
    },
  });
  const out = resolve(values.out);
  const site = join(out, 'site');
  mkdirSync(out, { recursive: true });
  if (!values.keep || !existsSync(join(site, 'versions.json'))) {
    // A build into a folder that has the versions already would change the first of them.
    writeSite(new Map(), site, { replace: ['1.0.0', '1.1.0', 'canary', 'latest'] });
    const built = await buildVersionedSite(site);
    built.fixture.remove();
    same('the build of 1.1.0 changes nothing in the folder 1.0.0', built.after, built.before);
  }
  const server = await serveSite(site, { port: 0 });
  const file = `${pathToFileURL(site).href}/`;
  const [browser, withFonts] = await Promise.all([launchChrome([NO_FONTS]), launchChrome()]);
  const inPage = async (check: (page: Page) => Promise<void>): Promise<void> => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    context.setDefaultTimeout(10_000);
    try {
      await check(await context.newPage());
    } finally {
      await context.close();
    }
  };
  try {
    await Promise.all([
      inPage((page) => checkPicker(page, 'http', server.url)),
      inPage((page) => checkPicker(page, 'file', file)),
      inPage((page) => checkSince(page, server.url)),
      checkNoScript(browser, server.url),
    ]);
    await Promise.all([
      checkViews(withFonts, 'old', `${server.url}1.0.0/en/${MOVED}`, out),
      checkViews(withFonts, 'list', `${server.url}versions.html`, out),
    ]);
    await checkViews(withFonts, 'arabic', `${server.url}1.0.0/ar/${QUEUE}`, out);
  } finally {
    await Promise.all([browser.close(), withFonts.close()]);
    await server.close();
  }
  writeFileSync(join(out, 'report.json'), `${JSON.stringify({ failures }, null, 2)}\n`);
  console.log(
    failures.length === 0 ? '\nEvery check passes.' : `\n${failures.length} checks fail.`,
  );
  return failures.length === 0 ? 0 : 1;
}

process.exitCode = await main();
