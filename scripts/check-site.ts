/**
 * @fileoverview
 * @summary Checks a built site in a real browser, at four sizes in four themes, with axe.
 * @description
 * The script serves a built site, and opens its main kinds of page with `playwright-core`. It uses
 * the installed Chrome, so it downloads no browser. For each size and theme:
 *
 * 1. It runs axe-core with the WCAG 2.2 A and AA rules, and records every violation.
 * 2. It checks that the page does not scroll sideways.
 * 3. It takes a screenshot.
 *
 * Then it checks that the code blocks have colors, also with the forced colors of Windows. The
 * heading of a page must stay in view, and the footer must never be above the end of the window. On
 * a phone, the page must fit in the window under the address bar, also after a shelf closes. The
 * dropdowns of the package bar must not overlap. The script also uses the Appearance panel as a
 * reader does. Then it changes the colors and the contrast of the device, and the page must follow
 * both with "System". The site must have its fonts, so a page asks no other server for a file.
 *
 * ```text
 *   sizes:  desktop 1920x1080 (the deck draws 4K at this size)  tablet 1024x768
 *           phone 390x844                                       watch 198x242
 *   themes: light  dark (liquid glass)  high contrast  high contrast dark
 * ```
 *
 * `--jobs` sets how many combinations of size and theme run together (default: 3). The search
 * timing runs alone, after the others, so they do not make it slower.
 *
 * It writes `report.json` and `index.html`, a review page with every screenshot. With
 * `--deck <folder>` (the slides of the design deck as HTML files), the review page shows each slide
 * next to the screenshots. A person then compares them. The script exits with code 1 when axe finds
 * a violation or a page scrolls sideways.
 *
 * It also exits with code 1 when an icon does not show with the forced colors of Windows
 * (high contrast), over HTTP or from disk.
 *
 * @example
 * Check the site of the fixture
 * ```bash
 * node scripts/check-site.ts --site docs-out --out .site-check
 * ```
 * @example
 * Compare with the deck
 * ```bash
 * node scripts/check-site.ts --site docs-out --out .site-check --deck path/to/deck/slides
 * ```
 * @author MathAid
 */

// The functions that run in the page use the DOM types.
/// <reference lib="dom" />

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { serveSite } from '@tsdocurator/site';
import type { Browser } from 'playwright-core';

import {
  axeSource,
  checkCopy,
  checkPhone,
  launchChrome,
  openPage,
  runAxe,
  shareFonts,
  SIZES,
  THEMES,
  type ICopyCheck,
  type IViolation,
} from './page-checks.ts';

/**
 * @summary The result of one page at one size in one theme.
 */
interface IResult {
  /** The path of the page in the site. */
  readonly page: string;
  /** The name of the size. */
  readonly size: string;
  /** The name of the theme. */
  readonly theme: string;
  /** The axe violations. */
  readonly violations: readonly IViolation[];
  /** How many CSS pixels the page scrolls sideways. 0 is right. */
  readonly overflow: number;
  /** The screenshot, relative to the output folder. */
  readonly screenshot: string;
}

/**
 * @summary The slides of the deck for each size and theme, when they exist in the deck folder.
 * @type {Readonly<Record<string, readonly string[]>>}
 */
const DECK_SLIDES: Readonly<Record<string, readonly string[]>> = {
  /** The four desktop slides, in the order of THEMES. */
  desktop: ['docs', 'docs-dark', 'docs-hc', 'docs-dark-hc'],
  /** The tablet slides. */
  tablet: ['tablet', 'tablet-dark', 'tablet-hc', 'tablet-dark-hc'],
  /** The phone slides. */
  phone: ['mobile', 'mobile-dark', 'mobile-hc', 'mobile-dark-hc'],
  /** The watch slides. */
  watch: ['watch', 'watch-dark', 'watch-hc', 'watch-dark-hc'],
};

/**
 * @summary Picks the pages to check. They are the overview, a package page, a symbol page with
 * members, the page with the most examples, the index, and the resources.
 * @description
 * The pages come from the first locale of the site. For each other locale, such as a
 * right-to-left one, the check adds its overview and its symbol page.
 * @param {string} site The folder of the site.
 * @returns {string[]} The paths of the pages, relative to the site.
 */
function pickPages(site: string): string[] {
  const html: string[] = [];
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) {
        walk(path);
      } else if (entry.name.endsWith('.html')) {
        html.push(relative(site, path).split('\\').join('/'));
      }
    }
  };
  walk(site);
  const overview = html.filter((path) => /^[^/]+\/[^/]+\/index\.html$/.test(path)).sort()[0];
  // The first locale is the one of the overview that the root page sends the reader to.
  const rootPage = readFileSync(join(site, 'index.html'), 'utf8');
  const first =
    /url=([^/"]+\/[^/"]+)\//.exec(rootPage)?.[1] ?? overview?.split('/').slice(0, 2).join('/');
  const api = html.filter(
    (path) => path.startsWith(`${first}/`) && path.includes('/api/') && !path.includes('/~use/'),
  );
  const project =
    api.find((path) => readFileSync(join(site, path), 'utf8').includes('id="entry-points"')) ??
    api.find((path) => path.endsWith('/index.html'));
  const symbol =
    api.find((path) => {
      const text = readFileSync(join(site, path), 'utf8');
      return text.includes('id="methods"') && text.includes('id="hierarchy"');
    }) ?? api.find((path) => readFileSync(join(site, path), 'utf8').includes('id="methods"'));
  const index = html.find(
    (path) => path.startsWith(`${first}/`) && path.endsWith('/index-all.html'),
  );
  // The list of resources and the largest resource page, which has the most Markdown.
  const resources = html.filter((path) => path.startsWith(`${first}/resources/`));
  const resource = resources
    .map((path) => [path, statSync(join(site, path)).size] as const)
    .sort((a, b) => b[1] - a[1])[0]?.[0];
  const resourceList = html.find((path) => path === `${first}/resources.html`);
  // The module page with the most examples.
  const examples = api
    .map(
      (path) =>
        [
          path,
          readFileSync(join(site, path), 'utf8').split('tdc-example-item').length - 1,
        ] as const,
    )
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])[0]?.[0];
  const start = `${first}/index.html`;
  const others = html
    .filter((path) => /^[^/]+\/[^/]+\/index\.html$/.test(path) && path !== start)
    .flatMap((path) => {
      const locale = path.split('/').slice(0, 2).join('/');
      const other =
        symbol === undefined ? undefined : `${locale}/${symbol.slice((first ?? '').length + 1)}`;
      // A document with translations has most of the marks of a fallback.
      const documents = html.filter(
        (each) => each.startsWith(`${locale}/resources/`) && /\/(GUIDE|README)\.html$/.test(each),
      );
      return [path, other, documents[0]].filter(
        (each): each is string => each !== undefined && html.includes(each),
      );
    });
  // A page can have more than one role, such as the project page with the most examples.
  return [
    ...new Set([start, project, symbol, examples, index, resourceList, resource, ...others]),
  ].filter((path): path is string => path !== undefined && html.includes(path));
}

/**
 * @summary The data that the base script shares on `window.__TDC__`, as far as the check reads it.
 */
interface ISharedData {
  /** The number of searches that rendered their results. */
  readonly searchCount?: number;
  /** The time of the last search, from the input to the rendered results, in milliseconds. */
  readonly searchTiming?: number;
  /** The search index, when the page loaded it from disk. Over HTTP the worker has it. */
  readonly search?: ISearchRows;
}

/**
 * @summary The window of a page, as far as the check reads it.
 */
interface IWindowData {
  /** The data that the base script shares. */
  readonly __TDC__?: ISharedData;
}

/**
 * @summary The rows of the search index, as far as the check reads them.
 */
interface ISearchRows {
  /** The rows. The first cell is the name. */
  readonly entries: ReadonlyArray<readonly [string]>;
}

/**
 * @summary The result of the search timing on a slowed phone.
 */
interface ISearchTiming {
  /** The number of queries. */
  readonly queries: number;
  /** The median time from the input to the results, in milliseconds. */
  readonly median: number;
  /** The 95th percentile, in milliseconds. */
  readonly p95: number;
  /** The slowest query, in milliseconds. */
  readonly max: number;
  /** The axe violations with the search open and its results shown. */
  readonly violations: readonly IViolation[];
}

/**
 * @summary The budget of a search on a mid-range phone, in milliseconds.
 * @type {number}
 */
const SEARCH_BUDGET = 50;

/**
 * @summary The names to type when the page has no copy of the index (the worker has it).
 * @type {readonly string[]}
 */
const FALLBACK_WORDS: readonly string[] = [
  'queue',
  'store',
  'kernel',
  'packet',
  'stor',
  'auth',
  'sync',
  'log',
  'net',
  'set',
  'option',
  'control',
  'data',
  'error',
  'create',
  'state',
  'view',
  'unit',
  'host',
  'port',
];

/**
 * @summary Times the symbol search on a phone with a slowed CPU (the limit is 50 ms).
 *
 * @description
 * The page is a phone of 390 by 844 pixels with the CPU four times slower. This is the "mid-tier
 * mobile" setting of the Chrome DevTools. The function types partial names into the search field,
 * one at a time. The base script records the time from the input to the results on the page. The
 * first query loads the index, so it does not count.
 *
 * The search opens through the search button of the phone, as a reader opens it, and axe
 * checks the page with the results shown.
 *
 * @param {Browser} browser The browser.
 * @param {string} url The URL of a page of the site.
 * @param {string} axe The source of axe-core.
 * @returns {Promise<ISearchTiming | undefined>} The timing, or `undefined` when the site has no search.
 */
async function timeSearch(
  browser: Browser,
  url: string,
  axe: string,
): Promise<ISearchTiming | undefined> {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const shared = (): ISharedData => (window as unknown as IWindowData).__TDC__ ?? {};
  try {
    await openPage(page, url);
    if ((await page.$('#tdc-search-input')) === null) {
      return undefined;
    }
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const type = async (text: string): Promise<number> => {
      const before = await page.evaluate(`(${shared.toString()})().searchCount ?? 0`);
      await page.evaluate((value) => {
        const input = document.querySelector<HTMLInputElement>('#tdc-search-input');
        if (input !== null) {
          input.value = value;
          input.dispatchEvent(new Event('input'));
        }
      }, text);
      await page.waitForFunction(
        `((${shared.toString()})().searchCount ?? 0) > ${Number(before)}`,
        undefined,
        {
          timeout: 30_000,
        },
      );
      return Number(await page.evaluate(`(${shared.toString()})().searchTiming ?? 0`));
    };
    await page.click('.tdc-search-open');
    await type('a');
    const names = (await page.evaluate(
      `((${shared.toString()})().search?.entries ?? []).map((entry) => entry[0])`,
    )) as string[];
    const step = Math.max(1, Math.floor(names.length / 40));
    const words =
      names.length > 0 ? names.filter((_, position) => position % step === 0) : [...FALLBACK_WORDS];
    const times: number[] = [];
    for (const word of words.slice(0, 40)) {
      times.push(await type(word.slice(0, Math.max(3, Math.ceil(word.length / 2)))));
    }
    times.sort((a, b) => a - b);
    const at = (fraction: number): number =>
      times[Math.min(times.length - 1, Math.floor(times.length * fraction))] ?? 0;
    // The results of the last query are open now: check them as a reader meets them.
    const violations = await runAxe(page, axe);
    return {
      queries: times.length,
      median: at(0.5),
      p95: at(0.95),
      max: times[times.length - 1] ?? 0,
      violations,
    };
  } finally {
    await context.close();
  }
}

/**
 * @summary The least contrast of an icon with its background (WCAG 2.2, 1.4.11).
 * @type {number}
 */
const ICON_CONTRAST = 3;

/**
 * @summary The place of one icon in the window.
 */
interface IIconPlace {
  /** The classes of the icon. */
  readonly name: string;
  /** The left side, the top, the width and the height, in CSS pixels. */
  readonly box: readonly [number, number, number, number];
}

/**
 * @summary The result of the icon check with forced colors.
 */
interface IIconCheck {
  /** The number of icons that the check looked at. */
  readonly count: number;
  /** The icons that do not show: the address of the page, the color scheme of the system and the classes. */
  readonly hidden: readonly string[];
}

/**
 * @summary Finds the icons that do not show with the forced colors of Windows (high contrast).
 *
 * @description
 * The function compares the pixels of each icon in a screenshot, so it finds an icon in the
 * color of its background for any cause. The saved theme is the opposite of the system. The
 * colors of the theme are then wrong on the page, and only a system color shows.
 *
 * @param {Browser} browser The browser.
 * @param {readonly string[]} addresses The pages, over HTTP or from disk.
 * @returns {Promise<IIconCheck>} The number of icons and the hidden ones.
 */
async function checkForcedIcons(
  browser: Browser,
  addresses: readonly string[],
): Promise<IIconCheck> {
  const hidden: string[] = [];
  let count = 0;
  const check = async (system: 'light' | 'dark'): Promise<void> => {
    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      colorScheme: system,
      forcedColors: 'active',
      reducedMotion: 'reduce',
    });
    await shareFonts(context);
    await context.addInitScript(
      (saved) => {
        localStorage.setItem('platform:theme', JSON.stringify(saved));
      },
      { colorScheme: system === 'dark' ? 'light' : 'dark', contrast: 'normal' },
    );
    const page = await context.newPage();
    // An empty page reads the screenshots, because a page from disk cannot.
    const reader = await browser.newPage();
    for (const address of addresses) {
      await openPage(page, address);
      // The button that copies a block is transparent until the reader is there.
      await page.addStyleTag({ content: '.tdc-copy-button { opacity: 1; transition: none; }' });
      // A font that comes late moves the icons.
      await page.evaluate(async () => {
        await document.fonts.ready;
      });
      const icons = await page.evaluate(() =>
        [...document.querySelectorAll('.tdc-icon')].flatMap((icon): IIconPlace[] => {
          const { x, y, width, height } = icon.getBoundingClientRect();
          // Another element can cover the icon, and the icon can be out of the window.
          const isOpen =
            width > 0 &&
            x >= 0 &&
            y >= 0 &&
            x + width <= innerWidth &&
            y + height <= innerHeight &&
            document.elementFromPoint(x + width / 2, y + height / 2) === icon;
          return isOpen ? [{ name: icon.className, box: [x, y, width, height] }] : [];
        }),
      );
      const contrasts = await reader.evaluate(
        async ({ image, boxes }) => {
          const answer = await fetch(`data:image/png;base64,${image}`);
          const bitmap = await createImageBitmap(await answer.blob());
          const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
          const drawing = canvas.getContext('2d');
          drawing?.drawImage(bitmap, 0, 0);
          return boxes.map(([x, y, width, height]) => {
            const pixels = drawing?.getImageData(x, y, width, height).data ?? [];
            let darkest = 1;
            let lightest = 0;
            for (let at = 0; at < pixels.length; at += 4) {
              // The relative luminance of WCAG.
              const [red = 0, green = 0, blue = 0] = [...pixels.slice(at, at + 3)].map((value) =>
                value <= 10 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4,
              );
              const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
              darkest = Math.min(darkest, luminance);
              lightest = Math.max(lightest, luminance);
            }
            return (lightest + 0.05) / (darkest + 0.05);
          });
        },
        {
          image: (await page.screenshot()).toString('base64'),
          boxes: icons.map((icon) => icon.box),
        },
      );
      count += icons.length;
      icons.forEach((icon, position) => {
        if ((contrasts[position] ?? 0) < ICON_CONTRAST) {
          hidden.push(`${address} (${system}): ${icon.name}`);
        }
      });
    }
    await reader.close();
    await context.close();
  };
  await Promise.all([check('light'), check('dark')]);
  return { count, hidden };
}

/**
 * @summary Renders the slides of the deck as screenshots, for the review page.
 * @param {Browser} browser The browser.
 * @param {string} deck The folder with the slide HTML files.
 * @param {string} out The output folder.
 * @returns {Promise<Map<string, string>>} The screenshot of each slide, by slide name, relative to the output folder.
 */
async function renderDeck(
  browser: Browser,
  deck: string,
  out: string,
): Promise<Map<string, string>> {
  const shots = new Map<string, string>();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  for (const name of Object.values(DECK_SLIDES).flat()) {
    const file = join(deck, `${name}.html`);
    if (!existsSync(file)) {
      continue;
    }
    // A slide is a fragment: a <section> of 1920 by 1080 with absolute children.
    await page.setContent(
      `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Serif&family=JetBrains+Mono:wght@400;500&family=Wire+One&display=swap"><style>body{margin:0}section{position:relative;width:1920px;height:1080px;overflow:hidden}p,h1,h2,h3{margin:0}</style></head><body>${readFileSync(file, 'utf8')}</body></html>`,
      { waitUntil: 'networkidle' },
    );
    const path = `deck/${name}.png`;
    await page.screenshot({ path: join(out, path) });
    shots.set(name, path);
  }
  await page.close();
  return shots;
}

/**
 * @summary Writes the review page: for each page and size, the four themes side by side, and the deck slides.
 * @param {string} out The output folder.
 * @param {readonly IResult[]} results The results.
 * @param {ReadonlyMap<string, string>} deck The screenshots of the deck slides.
 * @returns {void}
 */
function writeReview(
  out: string,
  results: readonly IResult[],
  deck: ReadonlyMap<string, string>,
): void {
  const escape = (text: string): string =>
    text.replace(
      /[&<>"]/g,
      (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] ?? char,
    );
  const rows: string[] = [];
  for (const size of SIZES) {
    const slides = (DECK_SLIDES[size.name] ?? []).flatMap((name) => {
      const path = deck.get(name);
      return path === undefined
        ? []
        : [
            `<figure><img src="${path}" alt="Deck slide ${name}"><figcaption>deck: ${name}</figcaption></figure>`,
          ];
    });
    if (slides.length > 0) {
      rows.push(`<h2>${size.name}: the deck</h2><div class="row">${slides.join('')}</div>`);
    }
    for (const page of [...new Set(results.map((result) => result.page))]) {
      const shots = results
        .filter((result) => result.size === size.name && result.page === page)
        .map((result) => {
          const problems = result.violations.length + (result.overflow > 0 ? 1 : 0);
          return `<figure${problems > 0 ? ' class="bad"' : ''}><img src="${result.screenshot}" alt="${escape(`${page} ${size.name} ${result.theme}`)}"><figcaption>${result.theme}${problems > 0 ? ` · ${problems} problems` : ''}</figcaption></figure>`;
        });
      rows.push(`<h2>${size.name}: ${escape(page)}</h2><div class="row">${shots.join('')}</div>`);
    }
  }
  writeFileSync(
    join(out, 'index.html'),
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Site check</title><style>body{font:14px system-ui;margin:16px;background:#f4f4f4}.row{display:flex;gap:12px;overflow-x:auto}figure{margin:0;flex:none;width:24%;min-width:260px}img{width:100%;border:1px solid #ccc;background:#fff}.bad figcaption{color:#b3261e;font-weight:600}</style></head><body><h1>Site check</h1><p>${results.length} page views. Each row shows the four themes: light, dark, high contrast, high contrast dark.</p>${rows.join('\n')}</body></html>\n`,
  );
}

/**
 * @summary Counts the text colors of the code blocks, in a normal window and with the forced colors of Windows.
 * @description axe checks the contrast of the colors in each theme. This finds code that has only one color.
 * @param {Browser} browser The browser.
 * @param {readonly string[]} addresses The pages.
 * @returns {Promise<readonly number[]>} The two numbers. An empty list when no page has code in TypeScript or JSON.
 */
async function countCodeColors(
  browser: Browser,
  addresses: readonly string[],
): Promise<readonly number[]> {
  const counts: number[] = [];
  let hasCode = false;
  for (const forcedColors of ['none', 'active'] as const) {
    const context = await browser.newContext({ forcedColors });
    const page = await context.newPage();
    const colors = new Set<string>();
    for (const address of addresses) {
      await page.goto(address);
      const blocks = page.locator('.tdc-code:is([data-language="ts"], [data-language="json"])');
      hasCode ||= (await blocks.count()) > 0;
      const own = await blocks
        .locator('span')
        .evaluateAll((parts) => parts.map((part) => getComputedStyle(part).color));
      own.forEach((color) => colors.add(color));
    }
    counts.push(colors.size);
    await context.close();
  }
  return hasCode ? counts : [];
}

/**
 * @summary Finds the pages whose heading goes out of view, whose footer is not at the bottom, or whose text fades two times.
 * @description
 * On a page that scrolls, the bar with the heading is not there at the start. At the end of the
 * page, it is at the top of the main part. The footer ends where the main part ends.
 * @param {Browser} browser The browser.
 * @param {readonly string[]} addresses The pages.
 * @returns {Promise<string[]>} One line for each problem.
 */
async function checkFrame(browser: Browser, addresses: readonly string[]): Promise<string[]> {
  const problems: string[] = [];
  // Light has no glass, and dark has it: with glass, the page goes on under the header (Q-44).
  const check = async (width: number, height: number, colorScheme: 'light' | 'dark') => {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme });
    await shareFonts(context);
    const page = await context.newPage();
    for (const address of addresses) {
      await openPage(page, address);
      const found = await page.evaluate(async () => {
        const main = document.querySelector('.tdc-main') as HTMLElement;
        const scroller =
          getComputedStyle(main).overflowY === 'visible'
            ? (main.parentElement as HTMLElement)
            : main;
        const bar = document.querySelector<HTMLElement>('.tdc-heading-bar');
        const heading = document.querySelector('h1');
        const footer = document.querySelector('.tdc-footer');
        const out: string[] = [];
        if (bar !== null && !bar.hidden) {
          out.push('the bar shows at the start of the page');
        }
        // The permalink of a member is beside its name (B-013).
        const lost = [...document.querySelectorAll('a.tdc-anchor')].filter((link) => {
          const name = (link.parentElement as Element).getBoundingClientRect();
          const { top, bottom } = link.getBoundingClientRect();
          return bottom <= name.top || top >= name.bottom;
        });
        if (lost.length > 0) {
          out.push(`${lost.length} permalinks are not beside their names`);
        }
        // The prose has an opacity, and a text in two such elements is too light (B-019).
        const prose = 'p, li, td, .tdc-prose';
        const isFaded = (element: Element): boolean =>
          Number(getComputedStyle(element).opacity) < 1;
        const faded = [...main.querySelectorAll(prose)].filter(isFaded);
        const twice = faded.filter((element) =>
          faded.some((other) => other !== element && other.contains(element)),
        );
        if (twice.length > 0) {
          out.push(`${twice.length} texts fade two times`);
        }
        scroller.scrollTop = scroller.scrollHeight;
        const edge = scroller.getBoundingClientRect();
        // The page can go on under the header and the package bar.
        const start = ['.tdc-header', '.tdc-bar']
          .map((part) => document.querySelector(part)?.getBoundingClientRect().bottom ?? 0)
          .reduce((one, two) => Math.max(one, two), edge.top);
        const isGlass = edge.top < start - 1;
        if (isGlass !== matchMedia('(prefers-color-scheme: dark)').matches) {
          out.push(`the page starts at ${Math.round(edge.top)}, the header ends at ${start}`);
        }
        if (document.documentElement.scrollWidth > innerWidth) {
          out.push('the page is wider than the window');
        }
        const isGone = (heading?.getBoundingClientRect().bottom ?? start + 1) <= start;
        // The observer of the bar answers some frames after the scroll, and later on a slow computer.
        for (let frame = 0; isGone && bar?.hidden === true && frame < 120; frame += 1) {
          await new Promise((done) => requestAnimationFrame(done));
        }
        const top = (bar?.firstElementChild?.getBoundingClientRect().top ?? -1) - start;
        // On glass, the bar has a gap of 12 px above it.
        const gap = isGlass ? 12 : 0;
        if (isGone && (bar === null || bar.hidden || Math.abs(top - gap) > 1)) {
          out.push('the heading is out of view, and the bar does not show it');
        }
        const end = footer?.getBoundingClientRect().bottom ?? 0;
        // The rail of a wide landing page is under the footer.
        if (scroller === main && Math.abs(end - edge.bottom) > 1) {
          out.push(
            `the footer ends at ${Math.round(end)}, and the page at ${Math.round(edge.bottom)}`,
          );
        }
        return out;
      });
      problems.push(
        ...found.map((problem) => `${address} (${width} px, ${colorScheme}): ${problem}`),
      );
    }
    await context.close();
  };
  await Promise.all([
    check(1440, 900, 'light'),
    check(390, 844, 'light'),
    check(1440, 900, 'dark'),
    check(390, 844, 'dark'),
  ]);
  return problems.sort();
}

/**
 * @summary What the Appearance panel and the colors of the page say.
 */
interface IAppearance {
  /** The color scheme that the panel shows: `light`, `dark` or `system`. */
  readonly scheme: string | undefined;
  /** `true` when the panel shows high contrast. */
  readonly contrast: boolean | undefined;
  /** `true` when the panel shows liquid glass. */
  readonly glass: boolean | undefined;
  /** The accent and the color of the page. */
  readonly colors: string;
  /** The color of the panels. It is translucent with liquid glass. */
  readonly panel: string;
  /** The surfaces that the panel shows: `flat`, `outlined` or `raised`. */
  readonly surfaces: string | undefined;
  /** `true` when the reader can pick raised surfaces. */
  readonly canRaise: boolean;
  /** `true` when the rail has a shadow. */
  readonly shadow: boolean;
  /** `true` when the page has a gradient, which only liquid glass has (Q-44). */
  readonly gradient: boolean;
  /** `true` when the page goes on under the header, as it does with liquid glass. */
  readonly under: boolean;
}

/**
 * @summary Finds the cases in which the Appearance panel, the page and the device do not agree.
 * @description
 * The device is light and has normal contrast at first. With "System", the page follows the color
 * scheme and the contrast of the device. It also does this when the reader has another accent,
 * raised surfaces and liquid glass (Q-41, Q-43, B-012). Only liquid glass has a gradient (Q-44). A
 * change of one option does not save an accent.
 * @param {Browser} browser The browser.
 * @param {string} address The page, over HTTP.
 * @returns {Promise<string[]>} One line for each problem.
 */
async function checkAppearance(browser: Browser, address: string): Promise<string[]> {
  const problems: string[] = [];
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: 'light',
    contrast: 'no-preference',
    reducedMotion: 'reduce',
  });
  await shareFonts(context);
  const page = await context.newPage();
  const read = (): Promise<IAppearance> =>
    page.evaluate(() => {
      const isOn = (name: string): boolean | undefined =>
        document.querySelector<HTMLInputElement>(`input[data-option="${name}"]`)?.checked;
      const style = getComputedStyle(document.documentElement);
      return {
        scheme: document.querySelector<HTMLInputElement>('[data-option="colorScheme"]:checked')
          ?.value,
        contrast: isOn('contrast'),
        glass: isOn('glass'),
        colors: ['primary', 'page']
          .map((name) => style.getPropertyValue(`--ds-color-${name}`))
          .join(' '),
        panel: style.getPropertyValue('--ds-color-panel'),
        surfaces: document.querySelector<HTMLInputElement>('[data-option="surfaces"]:checked')
          ?.value,
        canRaise:
          document.querySelector('[data-option="surfaces"][value="raised"]:enabled') !== null,
        // A shadow with no size and no color is no shadow.
        shadow: !/^(?:none|rgba\(0, 0, 0, 0\) 0px 0px 0px 0px(?:, )?)+$/.test(
          getComputedStyle(document.querySelector('.tdc-rail') as Element).boxShadow,
        ),
        gradient: getComputedStyle(document.body).backgroundImage !== 'none',
        under:
          (document.querySelector('.tdc-layout') as Element).getBoundingClientRect().top <
          (document.querySelector('.tdc-header') as Element).getBoundingClientRect().bottom,
      };
    });
  const pick = (value: string): Promise<void> =>
    page.locator(`label:has([data-option="colorScheme"][value="${value}"])`).click();
  // The panel, WebKrnl and the colors do not change in the same frame, and a slow computer needs
  // more time. So this waits for the wanted state, and for a state that does not change any more.
  const expect = async (
    what: string,
    wanted: unknown,
    part: (state: IAppearance) => unknown = (state) => state,
  ): Promise<IAppearance> => {
    const end = Date.now() + 10_000;
    let state = await read();
    for (;;) {
      await page.waitForTimeout(200);
      const next = await read();
      const isStill = JSON.stringify(next) === JSON.stringify(state);
      state = next;
      const found = JSON.stringify(part(state));
      if (isStill && found === JSON.stringify(wanted)) {
        return state;
      }
      if (Date.now() > end) {
        problems.push(`${what}: ${found}, not ${JSON.stringify(wanted)}`);
        return state;
      }
    }
  };
  await openPage(page, address);
  const start = await expect(
    'the first choice, with no gradient',
    ['system', false, false, false, false],
    (state) => [state.scheme, state.contrast, state.glass, state.gradient, state.under],
  );
  const hints = await page
    .locator('label:has([data-option="colorScheme"][value="system"])')
    .evaluate((label) => [
      label.getAttribute('title'),
      label.querySelector('input')?.getAttribute('title'),
    ]);
  if (!hints[0] || hints[0] !== hints[1]) {
    problems.push('"System" has no tooltip, or its radio button has another one');
  }

  await page.emulateMedia({ contrast: 'more' });
  const high = await expect(
    'high contrast on the device, with no shadows',
    [true, true, 'outlined', false, false],
    (state) => [
      state.contrast,
      state.colors !== start.colors,
      state.surfaces,
      state.canRaise,
      state.shadow,
    ],
  );
  await page.emulateMedia({ contrast: 'no-preference' });
  await expect('normal contrast again', start);

  // Another accent, raised surfaces and liquid glass, which high contrast must not have.
  await page.locator('.tdc-swatches label').last().click();
  await page.locator('label:has([data-option="surfaces"][value="raised"])').click();
  await page.locator('input[data-option="glass"]').click();
  const glass = await expect(
    'liquid glass, with the gradient and the page under it',
    ['system', false, true, true, true, true],
    (state) => [
      state.scheme,
      state.contrast,
      state.glass,
      state.gradient,
      state.under,
      state.colors !== start.colors,
    ],
  );
  await expect('raised', ['raised', true, true], (state) => [
    state.surfaces,
    state.canRaise,
    state.shadow,
  ]);
  await page.emulateMedia({ contrast: 'more' });
  await expect('high contrast on the device wins over the accent, the shadow and the glass', high);
  await page.emulateMedia({ contrast: 'no-preference' });
  await expect('normal contrast on the device', glass);

  await pick('dark');
  const dark = await expect('dark', ['dark', true], (state) => [
    state.scheme,
    state.colors !== glass.colors,
  ]);
  await page.emulateMedia({ colorScheme: 'dark' });
  await pick('light');
  await expect('light on a dark device', { ...glass, scheme: 'light' });
  await openPage(page);
  await expect('light on the next page', 'light', (state) => state.scheme);

  // "System" gives the contrast back to the device too. High contrast turned the glass off.
  await page.locator('input[data-option="contrast"]').click();
  await expect('high contrast', true, (state) => state.contrast);
  await pick('system');
  const system = await expect(
    'system on a dark device, with no glass and no gradient',
    ['system', false, dark.colors, false, false, false],
    (state) => [
      state.scheme,
      state.contrast,
      state.colors,
      state.glass,
      state.gradient,
      state.under,
    ],
  );
  await openPage(page);
  await expect('system on the next page', system);

  // An accent that the reader did not choose stays out of the storage, also after a reset. So the page
  // keeps the color of the project (B-017).
  await page.evaluate(() => localStorage.clear());
  await openPage(page);
  const pickWidth = async (width: string): Promise<void> => {
    await page.locator(`label:has([data-option="width"][value="${width}"])`).click();
    await openPage(page);
    const accent = await page.locator('html').getAttribute('data-accent');
    if (accent !== null) {
      problems.push(`the width "${width}" saves the accent "${accent}", which nobody chose`);
    }
  };
  await pickWidth('comfort');
  await page.locator('.tdc-swatches label').last().click();
  await page.locator('[data-option-reset]').click();
  await pickWidth('compact');

  // Dark has glass by default, but not when the device asks for less transparency.
  await page.evaluate(() => localStorage.clear());
  await openPage(page);
  const plain = (state: IAppearance): unknown => [state.glass, state.gradient, state.under];
  await expect('dark by default', [true, true, true], plain);
  const session = await context.newCDPSession(page);
  await session.send('Emulation.setEmulatedMedia', {
    features: [
      { name: 'prefers-color-scheme', value: 'dark' },
      { name: 'prefers-reduced-motion', value: 'reduce' },
      { name: 'prefers-reduced-transparency', value: 'reduce' },
    ],
  });
  await expect('less transparency', [false, false, false], plain);
  await page.locator('input[data-option="glass"]').click();
  await expect('glass that the reader asks for', [true, true, true], plain);
  await context.close();
  return problems;
}

/**
 * @summary Finds the states in which a page has the wrong theme before the enhanced layer starts.
 * @description
 * Until then, the page has only the attributes that the reader chose, and the CSS must read the rest
 * from the device (B-018). The check compares each state with the same theme by choice of the reader.
 * @param {Browser} browser The browser.
 * @param {string} address The page, over HTTP.
 * @returns {Promise<string[]>} One line for each problem.
 */
async function checkFirstTheme(browser: Browser, address: string): Promise<string[]> {
  const problems: string[] = [];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route('**/assets/js/enhanced.js*', (route) => route.abort());
  const page = await context.newPage();
  await openPage(page, address);
  const names = await page.evaluate(() => [
    ...new Set(
      [...document.styleSheets]
        .flatMap((sheet) => (sheet.href?.startsWith(location.origin) ? [...sheet.cssRules] : []))
        .flatMap((rule) => rule.cssText.match(/--ds-(?:color|glass|code)-[a-z-]+(?=:)/g) ?? []),
    ),
  ]);
  const themeOf = (scheme?: string, contrast?: string): Promise<string> =>
    page.evaluate(
      ({ tokens, attributes }) => {
        const root = document.documentElement;
        for (const [name, value] of Object.entries(attributes)) {
          if (value === null) {
            root.removeAttribute(name);
          } else {
            root.setAttribute(name, value);
          }
        }
        const style = getComputedStyle(root);
        return tokens.map((name) => `${name}:${style.getPropertyValue(name)}`).join(';');
      },
      {
        tokens: names,
        attributes: { 'data-color-scheme': scheme ?? null, 'data-contrast': contrast ?? null },
      },
    );
  for (const colorScheme of ['light', 'dark'] as const) {
    for (const contrast of ['no-preference', 'more'] as const) {
      await page.emulateMedia({ colorScheme, contrast });
      for (const scheme of [undefined, 'light', 'dark']) {
        for (const chosen of [undefined, 'normal', 'more']) {
          const wanted = await themeOf(
            scheme ?? colorScheme,
            chosen ?? (contrast === 'more' ? 'more' : 'normal'),
          );
          if (names.length === 0 || (await themeOf(scheme, chosen)) !== wanted) {
            problems.push(
              `the device has ${colorScheme} and ${contrast}, the reader chose ${scheme ?? 'no scheme'} and ${chosen ?? 'no contrast'}: the page starts with another theme`,
            );
          }
        }
      }
    }
  }
  await context.close();
  return problems;
}

/**
 * @summary Checks that a page gets its fonts from the site, over HTTP and from the disk, and that it asks no other server.
 * @param {Browser} browser The browser.
 * @param {readonly string[]} addresses The addresses of one page.
 * @returns {Promise<string[]>} The problems.
 */
async function checkFonts(browser: Browser, addresses: readonly string[]): Promise<string[]> {
  const problems: string[] = [];
  for (const address of addresses) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const { protocol, host } = new URL(address);
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (
        !/^(?:data|blob):$/.test(url.protocol) &&
        (url.protocol !== protocol || url.host !== host)
      ) {
        problems.push(`${protocol} the page asks ${url.host} for a file`);
      }
    });
    await openPage(page, address);
    const missing = await page.evaluate(async () => {
      await document.fonts.ready;
      const loaded = new Set(
        [...document.fonts]
          .filter((font) => font.status === 'loaded')
          .map((font) => font.family.replaceAll(/["']/g, '')),
      );
      const style = getComputedStyle(document.documentElement);
      return ['heading', 'body', 'code']
        .map((role) => style.getPropertyValue(`--ds-font-family-${role}`))
        .map((families) => (families.split(',')[0] ?? '').replaceAll(/["']/g, '').trim())
        .filter((family) => !loaded.has(family));
    });
    problems.push(...missing.map((family) => `${protocol} the font "${family}" does not load`));
    await context.close();
  }
  return problems;
}

/**
 * @summary Runs the check: reads the arguments, serves the site, checks every page view, and writes the report and the review page.
 * @returns {Promise<number>} The exit code: 0 when every page view passes, 1 when one fails, 2 for wrong arguments.
 */
async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      site: { type: 'string' },
      out: { type: 'string', default: '.site-check' },
      deck: { type: 'string' },
      pages: { type: 'string' },
      jobs: { type: 'string', default: '3' },
    },
  });
  const jobs = Math.max(1, Math.floor(Number(values.jobs)) || 1);
  if (values.site === undefined) {
    console.error(
      'Usage: node scripts/check-site.ts --site <built site> [--out <folder>] [--deck <slides folder>] [--pages a.html,b.html] [--jobs 3]',
    );
    return 2;
  }
  const site = resolve(values.site);
  const out = resolve(values.out);
  mkdirSync(join(out, 'shots'), { recursive: true });
  mkdirSync(join(out, 'deck'), { recursive: true });
  const axe = axeSource();
  const pages = values.pages === undefined ? pickPages(site) : values.pages.split(',');
  const server = await serveSite(site, { port: 0 });
  const browser = await launchChrome();
  let icons: IIconCheck;
  const results: IResult[] = [];
  let search: ISearchTiming | undefined;
  let colors: readonly number[];
  let frame: readonly string[];
  let phone: readonly string[];
  let copy: ICopyCheck;
  let appearance: readonly string[];
  try {
    // Each size and theme has its own browser context, so a few of them can run together.
    const views = THEMES.flatMap((theme) => SIZES.map((size) => ({ theme, size })));
    const check = async ({ theme, size }: (typeof views)[number]): Promise<void> => {
      const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        colorScheme: theme.colorScheme,
        reducedMotion: 'reduce',
      });
      await shareFonts(context);
      // The saved appearance applies before the first paint, as for a reader who chose it.
      await context.addInitScript(
        (saved) => {
          localStorage.setItem('platform:theme', JSON.stringify(saved));
        },
        { colorScheme: theme.colorScheme, contrast: theme.contrast },
      );
      const page = await context.newPage();
      for (const path of pages) {
        await openPage(page, `${server.url}${path}`);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        const violations = await runAxe(page, axe);
        const screenshot = `shots/${path.replace(/[^A-Za-z0-9.-]+/g, '_')}.${size.name}.${theme.name}.png`;
        await page.screenshot({ path: join(out, screenshot) });
        results.push({
          page: path,
          size: size.name,
          theme: theme.name,
          violations,
          overflow,
          screenshot,
        });
        const problems = violations
          .map((violation) => `${violation.rule} (${violation.count})`)
          .join(', ');
        console.log(
          `${violations.length === 0 && overflow === 0 ? 'ok  ' : 'FAIL'} ${size.name.padEnd(7)} ${theme.name.padEnd(8)} ${path}${overflow > 0 ? ` overflow ${overflow}px` : ''}${problems === '' ? '' : ` axe: ${problems}`}`,
        );
      }
      await context.close();
    };
    const queue = [...views];
    await Promise.all(
      Array.from({ length: jobs }, async () => {
        for (let view = queue.shift(); view !== undefined; view = queue.shift()) {
          await check(view);
        }
      }),
    );
    const deck =
      values.deck === undefined
        ? new Map<string, string>()
        : await renderDeck(browser, resolve(values.deck), out);
    writeReview(out, results, deck);
    colors = await countCodeColors(
      browser,
      pages.map((path) => `${server.url}${path}`),
    );
    frame = await checkFrame(
      browser,
      pages.map((path) => `${server.url}${path}`),
    );
    phone = await checkPhone(
      browser,
      pages.map((path) => `${server.url}${path}`),
    );
    copy = await checkCopy(
      browser,
      pages.map((path) => `${server.url}${path}`),
    );
    appearance =
      pages[0] === undefined
        ? []
        : (
            await Promise.all([
              ...[checkAppearance, checkFirstTheme].map((check) =>
                check(browser, `${server.url}${pages[0]}`),
              ),
              checkFonts(browser, [
                `${server.url}${pages[0]}`,
                pathToFileURL(join(site, pages[0])).href,
              ]),
            ])
          ).flat();
    const searchPage = pages.find((path) => path.includes('/api/')) ?? pages[0];
    search =
      searchPage === undefined
        ? undefined
        : await timeSearch(browser, `${server.url}${searchPage}`, axe);
    icons = await checkForcedIcons(
      browser,
      pages.flatMap((path) => [`${server.url}${path}`, pathToFileURL(join(site, path)).href]),
    );
  } finally {
    await browser.close();
    await server.close();
  }
  writeFileSync(
    join(out, 'report.json'),
    `${JSON.stringify({ pages: results, search, icons }, null, 2)}\n`,
  );
  const failed = results.filter((result) => result.violations.length > 0 || result.overflow > 0);
  console.log(
    `\n${results.length - failed.length} of ${results.length} page views pass. Review: ${join(out, 'index.html')}`,
  );
  // Each page has icons in its header, so a check of no icon is a failure too.
  const isIconHidden = icons.hidden.length > 0 || icons.count === 0;
  console.log(
    `${isIconHidden ? 'FAIL' : 'ok  '} ${icons.count - icons.hidden.length} of ${icons.count} icons show with forced colors${icons.hidden
      .slice(0, 5)
      .map((icon) => `\n     ${icon}`)
      .join('')}`,
  );
  const slow = search !== undefined && (search.p95 > SEARCH_BUDGET || search.violations.length > 0);
  if (search !== undefined) {
    const problems = search.violations
      .map((violation) => `${violation.rule} (${violation.count})`)
      .join(', ');
    console.log(
      `${slow ? 'FAIL' : 'ok  '} search on a phone with a 4x slower CPU: median ${search.median.toFixed(1)} ms, p95 ${search.p95.toFixed(1)} ms, max ${search.max.toFixed(1)} ms (${search.queries} queries, budget ${SEARCH_BUDGET} ms)${problems === '' ? '' : `; axe with the results open: ${problems}`}`,
    );
  }
  // A page with code has a keyword and a name, or a string, at least.
  const isPlain = colors.some((count) => count < 2);
  if (colors.length > 0) {
    console.log(
      `${isPlain ? 'FAIL' : 'ok  '} the code blocks have ${colors[0]} colors, and ${colors[1]} with forced colors`,
    );
  }
  console.log(
    `${frame.length > 0 ? 'FAIL' : 'ok  '} the heading stays in view, the footer is at the bottom, and no text fades two times${frame
      .map((problem) => `\n     ${problem}`)
      .join('')}`,
  );
  console.log(
    `${phone.length > 0 ? 'FAIL' : 'ok  '} the page and the package bar fit on a phone${phone
      .map((problem) => `\n     ${problem}`)
      .join('')}`,
  );
  console.log(
    `${copy.problems.length > 0 ? 'FAIL' : 'ok  '} a reader can copy each of the ${copy.count} blocks of code${copy.problems
      .map((problem) => `\n     ${problem}`)
      .join('')}`,
  );
  console.log(
    `${appearance.length > 0 ? 'FAIL' : 'ok  '} the Appearance panel works, and "System" follows the device${appearance
      .map((problem) => `\n     ${problem}`)
      .join('')}`,
  );
  return failed.length > 0 ||
    slow ||
    isPlain ||
    isIconHidden ||
    frame.length > 0 ||
    phone.length > 0 ||
    copy.problems.length > 0 ||
    appearance.length > 0
    ? 1
    : 0;
}

process.exitCode = await main();
