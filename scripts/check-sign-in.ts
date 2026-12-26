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
 * The way of the reader is in `sign-in-checks.ts`, because `check-apps.ts` does it on each
 * framework project too. This script also looks at the views (the locked page, the dialog, the
 * complete page and the landing page) at every size in every theme, with axe.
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
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { serveSite } from '@tsdocurator/site';
import type { Browser, BrowserContext } from 'playwright-core';

import { run } from '../packages/cli/src/index.ts';
import { TYPESCRIPT_FROM } from '../packages/cli/test/helpers.ts';
import { axeSource, launchChrome, NO_FONTS, runAxe, SIZES, THEMES } from './page-checks.ts';
import {
  checkProblems,
  checkReader,
  complete,
  PLAN,
  signIn,
  startServers,
  type IReport,
  type IServedSite,
  type IServers,
} from './sign-in-checks.ts';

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
 * @summary Builds the static site, and serves it.
 * @param {string} folder The output folder.
 * @param {string} workspace The workspace.
 * @param {string} config The config file.
 * @returns {Promise<IServedSite>} The site.
 */
async function buildSite(folder: string, workspace: string, config: string): Promise<IServedSite> {
  const code = await run(
    [
      ...['build', workspace, '--config', config, '--out', folder, '--workers', '0'],
      ...['--typescript', join(TYPESCRIPT_FROM, 'node_modules', 'typescript')],
    ],
    { stdout: process.stdout, stderr: process.stderr },
  );
  if (code !== 0) {
    throw new Error('The build failed.');
  }
  const { url, close } = await serveSite(folder, { port: 0 });
  return { url, close, closed: `${folder}-protected` };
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
  const servers = await startServers((workspace, config) =>
    buildSite(join(out, 'site'), workspace, config),
  );
  const browser = await launchChrome([NO_FONTS]);
  const inContext = async (
    name: string,
    check: (context: BrowserContext, servers: IServers, report: IReport) => Promise<void>,
  ): Promise<void> => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    context.setDefaultTimeout(10_000);
    try {
      await check(context, servers, { record, same });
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
