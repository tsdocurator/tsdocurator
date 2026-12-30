/**
 * @fileoverview
 * @summary The parts that the browser checks share: the sizes, the themes, Chrome and the axe rules.
 * @description
 * ```text
 *   check-site.ts        every page view: axe, sideways scroll and the time of the search
 *   check-playground.ts  the examples: run, edit, stop, and the sandbox
 * ```
 * @author MathAid
 */

// The functions that run in the page use the DOM types.
/// <reference lib="dom" />

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import {
  chromium,
  errors,
  type Browser,
  type BrowserContext,
  type Page,
  type Request,
} from 'playwright-core';

/**
 * @summary One size of the check.
 */
export interface ISize {
  /** The name of the size. */
  readonly name: string;
  /** The width of the viewport, in CSS pixels. */
  readonly width: number;
  /** The height of the viewport, in CSS pixels. */
  readonly height: number;
}

/**
 * @summary One theme of the check: the WebKrnl appearance to save before the page loads.
 */
export interface ITheme {
  /** The name of the theme. */
  readonly name: string;
  /** The saved color scheme. */
  readonly colorScheme: 'light' | 'dark';
  /** The saved contrast. */
  readonly contrast: 'normal' | 'more';
}

/**
 * @summary One violation of an axe rule on one page.
 */
export interface IViolation {
  /** The id of the axe rule, for example `color-contrast`. */
  readonly rule: string;
  /** The impact: minor, moderate, serious or critical. */
  readonly impact: string;
  /** The text of the rule. */
  readonly help: string;
  /** The number of elements that break the rule. */
  readonly count: number;
  /** The selectors of the first elements, to find them. */
  readonly targets: readonly string[];
}

/**
 * @summary The result of the check of the copy buttons.
 */
export interface ICopyCheck {
  /** The number of blocks of code in the pages. */
  readonly count: number;
  /** One line for each problem. */
  readonly problems: readonly string[];
}

/**
 * @summary Opens a page, and waits for the complete page.
 *
 * @description
 * `networkidle` is not sufficient. It means that there was no request for 500 ms. On a slow
 * computer, Chrome can still read a large page then. The end of the page is not there, and its
 * scripts did not run. So this function waits for the `load` event first.
 *
 * Sometimes a page loads, and then never gets quiet. It is rare, and the reason is not known. Then the
 * function writes the addresses of the open requests, and loads the page one more time. A page with a
 * request that really has no end fails, because it does not get quiet the second time either.
 *
 * @example
 * Example 1: Open a page of the site
 * ```ts
 * await openPage(page, `${server.url}1.0.0/en/index.html`);
 * ```
 *
 * @example
 * Example 2: Load the open page again
 * ```ts
 * await openPage(page);
 * ```
 *
 * @param {Page} page The page of the browser.
 * @param {string} [address] The address to open. With no address, the page loads again.
 * @returns {Promise<void>} Resolves when the page is complete.
 * @throws {Error} When a request of the page has no end, two times. The message names the requests.
 */
export async function openPage(page: Page, address?: string): Promise<void> {
  // The full index of a large project takes long on a slow computer that opens some pages at once.
  const timeout = 120_000;
  const open = new Set<Request>();
  const add = (request: Request): void => void open.add(request);
  const remove = (request: Request): void => void open.delete(request);
  page.on('request', add).on('requestfinished', remove).on('requestfailed', remove);
  try {
    for (let isSecond = false; ; isSecond = true) {
      open.clear();
      await (address === undefined || isSecond
        ? page.reload({ waitUntil: 'load', timeout })
        : page.goto(address, { waitUntil: 'load', timeout }));
      try {
        await page.waitForLoadState('networkidle');
        return;
      } catch (error) {
        if (!(error instanceof errors.TimeoutError)) {
          throw error;
        }
        const urls = [...open].map((request) => request.url()).join(', ') || 'none that is known';
        const problem = `${page.url()} has requests with no end: ${urls}`;
        if (isSecond) {
          throw new Error(problem, { cause: error });
        }
        console.log(`note ${problem}. The page loads one more time.`);
      }
    }
  } finally {
    page.off('request', add).off('requestfinished', remove).off('requestfailed', remove);
  }
}

/**
 * @summary The sizes of the deck.
 * @type {readonly ISize[]}
 */
export const SIZES: readonly ISize[] = [
  { name: 'desktop', width: 1920, height: 1080 },
  { name: 'tablet', width: 1024, height: 768 },
  { name: 'phone', width: 390, height: 844 },
  { name: 'watch', width: 198, height: 242 },
];

/**
 * @summary The themes of the deck.
 * @type {readonly ITheme[]}
 */
export const THEMES: readonly ITheme[] = [
  { name: 'light', colorScheme: 'light', contrast: 'normal' },
  { name: 'dark', colorScheme: 'dark', contrast: 'normal' },
  { name: 'hc-light', colorScheme: 'light', contrast: 'more' },
  { name: 'hc-dark', colorScheme: 'dark', contrast: 'more' },
];

/**
 * @summary Runs axe-core on a page, or on one part of it, and returns the violations.
 * @param {Page} page The page.
 * @param {string} axe The source of axe-core.
 * @param {string} [part] The selector of the part. Default: the whole page.
 * @returns {Promise<IViolation[]>} The violations.
 */
export async function runAxe(page: Page, axe: string, part?: string): Promise<IViolation[]> {
  await page.addScriptTag({ content: axe });
  return page.evaluate(async (selector) => {
    const run = (
      window as unknown as {
        /** The axe API that the script tag adds. */
        readonly axe: {
          /** Runs the rules on the document. */
          readonly run: (
            context: Document | string,
            options: object,
          ) => Promise<{
            /** The broken rules. */
            readonly violations: ReadonlyArray<{
              /** The rule id. */
              readonly id: string;
              /** The impact. */
              readonly impact: string | null;
              /** The help text. */
              readonly help: string;
              /** The elements that break the rule. */
              readonly nodes: ReadonlyArray<{
                /** The selectors of the element. */
                readonly target: readonly unknown[];
              }>;
            }>;
          }>;
        };
      }
    ).axe;
    const result = await run.run(selector ?? document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    return result.violations.map((violation) => ({
      rule: violation.id,
      impact: violation.impact ?? 'unknown',
      help: violation.help,
      count: violation.nodes.length,
      targets: violation.nodes.slice(0, 3).map((node) => node.target.map(String).join(' ')),
    }));
  }, part);
}

/**
 * @summary The argument of a Chrome that finds no Google Fonts. A site has its fonts, but a page in some languages needs one of Google, and waits for that server.
 * @type {string}
 */
export const NO_FONTS =
  '--host-resolver-rules=MAP fonts.googleapis.com ~NOTFOUND, MAP fonts.gstatic.com ~NOTFOUND';

/**
 * @summary A font file, or a font style sheet. It stays after its context closes.
 */
interface IFontFile {
  /** The status of the answer. */
  readonly status: number;
  /** The headers of the answer. */
  readonly headers: Readonly<Record<string, string>>;
  /** The content. */
  readonly body: Buffer;
}

/** The answers of the font servers, by address. Every context of the check shares them. */
const fonts = new Map<string, Promise<IFontFile>>();

/**
 * @summary Loads each font file one time for all contexts of a check.
 * @description
 * A new context has an empty cache, so each one loads the fonts again. On a slow network, the pages
 * then wait longer than a check does. The pages still get the real fonts.
 * @param {BrowserContext} context The context.
 * @returns {Promise<void>}
 */
export async function shareFonts(context: BrowserContext): Promise<void> {
  await context.route(/^https:\/\/fonts\.(?:googleapis|gstatic)\.com\//, async (route) => {
    const url = route.request().url();
    const load = async (): Promise<IFontFile> => {
      const response = await route.fetch({ timeout: 30_000 });
      return {
        status: response.status(),
        headers: response.headers(),
        body: await response.body(),
      };
    };
    const file = fonts.get(url) ?? load();
    fonts.set(url, file);
    try {
      await route.fulfill(await file);
    } catch {
      // The page shows with the fonts of the computer, as for a reader with no network.
      fonts.delete(url);
      await route.abort().catch(() => {});
    }
  });
}

/**
 * @summary Starts the installed Chrome, or the browser of `TSDOCURATOR_CHROME`.
 * @param {readonly string[]} [args] More command-line arguments.
 * @returns {Promise<Browser>} The browser.
 */
export function launchChrome(args: readonly string[] = []): Promise<Browser> {
  const executablePath = process.env['TSDOCURATOR_CHROME'];
  return chromium.launch(
    executablePath === undefined
      ? { channel: 'chrome', args: [...args] }
      : { executablePath, args: [...args] },
  );
}

/**
 * @summary Reads the source of axe-core, for {@linkcode runAxe}.
 * @returns {string} The source.
 */
export function axeSource(): string {
  return readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
}

/**
 * @summary The height of the address bar of a phone, in CSS pixels, as Chrome on Android has it.
 * @type {number}
 */
const ADDRESS_BAR = 56;

/** The links that open the shelves of a small screen, by the name of the shelf. */
const SHELVES = Object.freeze({
  sidebar: '.tdc-header .tdc-menu',
  'settings sheet': '.tdc-header .tdc-sheet-open',
} as const);

/**
 * @summary Finds the pages that do not fit on a phone: under its address bar, and in the row of the dropdowns.
 * @description
 * On a phone, `vh` is a part of the window with no address bar. `dvh` is a part of the window that
 * the reader sees. Chrome on a computer has no such bar, so both are the same there. The check
 * makes each `vh` of the style sheets larger, and the page then has the units of a phone:
 *
 * ```text
 *   +-------------+  --            --
 *   | address bar |   | 56 px       |
 *   +-------------+  --             | 100vh
 *   |             |   | 100dvh      |
 *   |   the page  |   | (window)    |
 *   +-------------+  --            --
 * ```
 *
 * A page that is higher than the window hides its footer. The button that closes a shelf is a link to
 * `#main`, so it then scrolls the window, and the header goes out of view. A reload does not help,
 * because the address still has `#main`.
 *
 * The dropdowns of the package bar must stay beside each other. The check gives them long names, so the
 * result does not depend on the names of the project.
 *
 * @param {Browser} browser The browser.
 * @param {readonly string[]} addresses The pages.
 * @returns {Promise<string[]>} One line for each problem.
 */
export async function checkPhone(
  browser: Browser,
  addresses: readonly string[],
): Promise<string[]> {
  const problems: string[] = [];
  const check = async (width: number, height: number): Promise<void> => {
    const context = await browser.newContext({
      viewport: { width, height },
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
    });
    await shareFonts(context);
    await context.route(/\.css(?:\?|$)/, async (route) => {
      if (/^https:\/\/fonts\./.test(route.request().url())) {
        await route.fallback();
        return;
      }
      // The server closes a connection that waits. The browser asks again then, and `fetch` must too.
      const response = await route.fetch({ maxRetries: 3 });
      const css = await response.text();
      const larger = `calc($1 * (1vh + ${ADDRESS_BAR / 100}px))`;
      await route.fulfill({ response, body: css.replace(/(?<![\w.-])(\d+)vh\b/g, larger) });
    });
    const page = await context.newPage();
    const look = async (address: string, when: string): Promise<void> => {
      const found = await page.evaluate(() => {
        const out: string[] = [];
        const place = (selector: string): DOMRect | undefined =>
          document.querySelector(selector)?.getBoundingClientRect();
        const end = place('.tdc-main')?.bottom ?? 0;
        if (end > innerHeight + 1) {
          out.push(`the page ends at ${Math.round(end)}, and the window at ${innerHeight}`);
        }
        if (scrollY > 0) {
          out.push(`the header went up by ${Math.round(scrollY)} px`);
        }
        const close = place(':is(.tdc-sidebar, .tdc-rail):target .tdc-drawer-close');
        if (/^#tdc-/.test(location.hash) && close === undefined) {
          out.push('the shelf is not open');
        }
        if (close !== undefined && (close.top < 0 || close.bottom > innerHeight)) {
          out.push('the button that closes the shelf is not in the window');
        }
        const names = [...document.querySelectorAll('.tdc-more-name')];
        const before = names.map(({ textContent }) => textContent);
        for (const more of ['', '-with-more', '-with-a-very-long-name-that-does-not-fit']) {
          names.forEach((name, index) => {
            name.textContent = `${before[index]}${more}`;
          });
          const boxes = ['.tdc-packages summary', '.tdc-modules summary', '.tdc-version']
            .map((part) =>
              document.querySelector<HTMLElement>(`:is(.tdc-bar, .tdc-header) ${part}`),
            )
            .filter((part) => part !== null && part.offsetParent !== null)
            .map((part) => (part as HTMLElement).getBoundingClientRect())
            .filter(({ top }) => top >= (place('.tdc-bar')?.top ?? 0))
            .sort((one, two) => one.left - two.left);
          if (boxes.some(({ left }, index) => left < (boxes[index - 1]?.right ?? 0))) {
            out.push(
              `the dropdowns of the bar overlap, with "${names.map(({ textContent }) => textContent).join('" and "')}"`,
            );
          }
        }
        names.forEach((name, index) => {
          name.textContent = before[index] ?? '';
        });
        return out;
      });
      problems.push(...found.map((text) => `${address} (${width}x${height}, ${when}): ${text}`));
    };
    for (const address of addresses) {
      await openPage(page, address);
      await look(address, 'at the start');
      for (const [name, opener] of Object.entries(SHELVES)) {
        // A landing page has no shelf, and then it has no link either.
        if (await page.locator(opener).isVisible()) {
          await page.locator(opener).click();
          await look(address, `with the ${name}`);
          await page.locator(':target .tdc-drawer-close').click();
          await look(address, `after the ${name}`);
        }
      }
      await openPage(page);
      await look(address, 'after a reload');
    }
    await context.close();
  };
  // A phone in both directions, and a tablet.
  await Promise.all([check(360, 612), check(740, 288), check(1024, 700)]);
  return problems.sort();
}

/**
 * @summary Finds the blocks of code that a reader cannot copy.
 *
 * @description
 * Each block must have one button, and the button must copy the text of its own block. The check has
 * its own clipboard, so it does not change the clipboard of the person at the computer.
 *
 * ```text
 *   computer   the button shows when the pointer or the focus is in the block
 *   phone      the button always shows, and it does not cover the code
 *   http       with no Clipboard API, the old way copies the text
 *   refused    the reader sees that the copy failed
 * ```
 *
 * @param {Browser} browser The browser.
 * @param {readonly string[]} addresses The pages.
 * @returns {Promise<ICopyCheck>} The number of blocks, and one line for each problem.
 */
export async function checkCopy(
  browser: Browser,
  addresses: readonly string[],
): Promise<ICopyCheck> {
  const problems: string[] = [];
  let count = 0;
  const check = async (device: string, clipboard: 'api' | 'field' | 'refused'): Promise<void> => {
    const isPhone = device === 'phone';
    const context = await browser.newContext({
      viewport: isPhone ? { width: 360, height: 740 } : { width: 1440, height: 900 },
      isMobile: isPhone,
      hasTouch: isPhone,
      reducedMotion: 'reduce',
    });
    await shareFonts(context);
    await context.addInitScript((kind) => {
      const copied: string[] = [];
      Object.assign(window, { copied });
      const write = async (text: string): Promise<void> => {
        if (kind === 'refused') {
          throw new DOMException('The check refuses it.', 'NotAllowedError');
        }
        copied.push(text);
      };
      Object.defineProperty(navigator, 'clipboard', {
        value: kind === 'field' ? undefined : { writeText: write },
      });
      document.execCommand = () => {
        const field = document.activeElement;
        if (kind !== 'field' || !(field instanceof HTMLTextAreaElement)) {
          return false;
        }
        copied.push(field.value.slice(field.selectionStart, field.selectionEnd));
        return true;
      };
    }, clipboard);
    const page = await context.newPage();
    for (const address of addresses) {
      await openPage(page, address);
      const found = await page.evaluate(
        async ({ isPhone, clipboard }) => {
          const out: string[] = [];
          const copied: readonly string[] = Reflect.get(window, 'copied');
          // A page with many examples starts with closed accordions, and nothing in them gets the focus.
          for (const accordion of document.querySelectorAll<HTMLDetailsElement>(
            'details:has(pre)',
          )) {
            accordion.open = true;
          }
          const blocks = [...document.querySelectorAll('pre')];
          const wait = async (done: () => boolean): Promise<void> => {
            for (let tries = 0; tries < 60 && !done(); tries += 1) {
              await new Promise((next) => {
                requestAnimationFrame(next);
              });
            }
          };
          for (const [index, pre] of blocks.entries()) {
            const name = `block ${index + 1}`;
            const buttons = pre.parentElement?.querySelectorAll<HTMLElement>('.tdc-copy-button');
            const button = buttons?.[0];
            if (button === undefined || buttons?.length !== 1) {
              out.push(`${name} has ${buttons?.length ?? 0} buttons`);
              continue;
            }
            if ((button.getAttribute('aria-label') ?? '').startsWith('copy.')) {
              out.push(`${name} has a button with no text`);
            }
            // A block that is hidden has no place on the page.
            if (pre.checkVisibility()) {
              const place = button.getBoundingClientRect();
              if (place.width < 24 || place.height < 24) {
                out.push(`${name} has a small button`);
              }
              if (isPhone && place.left < pre.getBoundingClientRect().right) {
                out.push(`the button of ${name} covers the code`);
              }
              if (!isPhone && getComputedStyle(button).opacity !== '0') {
                out.push(`the button of ${name} shows with no pointer there`);
              }
              button.focus();
              await wait(() => getComputedStyle(button).opacity === '1');
              if (getComputedStyle(button).opacity !== '1') {
                out.push(`the button of ${name} does not show with the focus`);
              }
            }
            // The blocks are many, and one is sufficient for each way to copy.
            if (index > 2 && clipboard !== 'api') {
              continue;
            }
            const status = button.nextElementSibling;
            const before = copied.length;
            button.click();
            await wait(() => status?.textContent !== '');
            const wanted = clipboard === 'refused' ? 'failed' : 'copied';
            if (button.dataset['result'] !== wanted || status?.textContent === '') {
              out.push(`the button of ${name} says "${button.dataset['result'] ?? ''}"`);
            }
            if (
              clipboard !== 'refused' &&
              (copied.length !== before + 1 ||
                copied.at(-1) !== (pre.textContent ?? '').replace(/\n+$/, ''))
            ) {
              out.push(`the button of ${name} copies another text`);
            }
            if (pre.checkVisibility() && document.activeElement !== button) {
              out.push(`the button of ${name} loses the focus`);
            }
          }
          return { count: blocks.length, out };
        },
        { isPhone, clipboard },
      );
      count += clipboard === 'api' && !isPhone ? found.count : 0;
      problems.push(...found.out.map((text) => `${address} (${device}, ${clipboard}): ${text}`));
    }
    await context.close();
  };
  await Promise.all([
    check('computer', 'api'),
    check('phone', 'api'),
    check('computer', 'field').then(async () => check('computer', 'refused')),
  ]);
  return { count, problems: problems.sort() };
}
