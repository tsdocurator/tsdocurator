/**
 * @fileoverview
 * @summary The exit check of milestone M5: a built site in a real browser, at four sizes in four themes, with axe.
 * @description
 * The script serves a built site, opens its main kinds of page in Chrome through
 * `playwright-core` (the installed Chrome; no browser download), and for each size and
 * theme:
 *
 * 1. runs axe-core with the WCAG 2.2 A and AA rules, and records every violation;
 * 2. checks that the page does not scroll sideways;
 * 3. takes a screenshot.
 *
 * Then it checks that the code blocks have colors, also with the forced colors of Windows.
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
 * `--deck <folder>` (the slides of the design deck as HTML files), the review page shows
 * each slide next to the screenshots, for the comparison by eye that the exit criterion
 * asks for. The script exits with code 1 when axe finds a violation or a page scrolls
 * sideways.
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
import { parseArgs } from 'node:util';

import { serveSite } from '@tsdocurator/site';
import type { Browser } from 'playwright-core';

import {
  axeSource,
  launchChrome,
  runAxe,
  shareFonts,
  SIZES,
  THEMES,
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
 * @summary Picks the pages to check: the overview, a package page, a symbol page with members, the page with the most examples, the index, and the resources.
 * @description
 * The pages come from the first locale of the site. For each other locale, such as a
 * right-to-left one, the check adds its overview and its symbol page (M7).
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
  // The list of resources and the largest resource page, which has the most Markdown (M8).
  const resources = html.filter((path) => path.startsWith(`${first}/resources/`));
  const resource = resources
    .map((path) => [path, statSync(join(site, path)).size] as const)
    .sort((a, b) => b[1] - a[1])[0]?.[0];
  const resourceList = html.find((path) => path === `${first}/resources.html`);
  // The module page with the most examples (M8.2).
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
      // A document with translations has most of the marks of a fallback (M8.3).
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
  /** The search index, when the page loaded it (from disk; over HTTP the worker has it). */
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
  /** The rows; the first cell is the name. */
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
 * @summary The M6 exit budget of a search on a mid-range phone, in milliseconds.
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
 * @summary Times the symbol search on a phone with a slowed CPU (M6 exit: under 50 ms).
 *
 * @description
 * The page is a phone of 390 by 844 pixels, with the CPU four times slower, which is the
 * "mid-tier mobile" setting of the Chrome DevTools. The function types partial names into
 * the search field, one at a time, and reads the time from the input to the rendered
 * results that the base script records. The first query loads the index and is not
 * counted.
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
    await page.goto(url, { waitUntil: 'networkidle' });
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
  const results: IResult[] = [];
  let search: ISearchTiming | undefined;
  let colors: readonly number[];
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
        await page.goto(`${server.url}${path}`, { waitUntil: 'networkidle' });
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
    const searchPage = pages.find((path) => path.includes('/api/')) ?? pages[0];
    search =
      searchPage === undefined
        ? undefined
        : await timeSearch(browser, `${server.url}${searchPage}`, axe);
  } finally {
    await browser.close();
    await server.close();
  }
  writeFileSync(
    join(out, 'report.json'),
    `${JSON.stringify({ pages: results, search }, null, 2)}\n`,
  );
  const failed = results.filter((result) => result.violations.length > 0 || result.overflow > 0);
  console.log(
    `\n${results.length - failed.length} of ${results.length} page views pass. Review: ${join(out, 'index.html')}`,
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
  return failed.length > 0 || slow || isPlain ? 1 : 0;
}

process.exitCode = await main();
