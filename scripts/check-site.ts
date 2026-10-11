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
 * ```text
 *   sizes:  desktop 1920x1080 (the deck draws 4K at this size)  tablet 1024x768
 *           phone 390x844                                       watch 198x242
 *   themes: light  dark (liquid glass)  high contrast  high contrast dark
 * ```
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

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { serveSite } from '@altjsdoc/site';
import { chromium, type Browser, type Page } from 'playwright-core';

/**
 * @summary One size of the check.
 */
interface ISize {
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
interface ITheme {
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
interface IViolation {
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
 * @summary The sizes of the deck.
 * @type {readonly ISize[]}
 */
const SIZES: readonly ISize[] = [
  { name: 'desktop', width: 1920, height: 1080 },
  { name: 'tablet', width: 1024, height: 768 },
  { name: 'phone', width: 390, height: 844 },
  { name: 'watch', width: 198, height: 242 },
];

/**
 * @summary The themes of the deck.
 * @type {readonly ITheme[]}
 */
const THEMES: readonly ITheme[] = [
  { name: 'light', colorScheme: 'light', contrast: 'normal' },
  { name: 'dark', colorScheme: 'dark', contrast: 'normal' },
  { name: 'hc-light', colorScheme: 'light', contrast: 'more' },
  { name: 'hc-dark', colorScheme: 'dark', contrast: 'more' },
];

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
 * @summary Picks the pages to check: the overview, a package page, a symbol page with members, and the index.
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
  const api = html.filter((path) => path.includes('/api/') && !path.includes('/~use/'));
  const project =
    api.find((path) => readFileSync(join(site, path), 'utf8').includes('id="entry-points"')) ??
    api.find((path) => path.endsWith('/index.html'));
  const symbol =
    api.find((path) => {
      const text = readFileSync(join(site, path), 'utf8');
      return text.includes('id="methods"') && text.includes('id="hierarchy"');
    }) ?? api.find((path) => readFileSync(join(site, path), 'utf8').includes('id="methods"'));
  const index = html.find((path) => path.endsWith('/index-all.html'));
  return [overview, project, symbol, index].filter((path): path is string => path !== undefined);
}

/**
 * @summary Runs axe-core on a page and returns its violations.
 * @param {Page} page The page.
 * @param {string} axe The source of axe-core.
 * @returns {Promise<IViolation[]>} The violations.
 */
async function runAxe(page: Page, axe: string): Promise<IViolation[]> {
  await page.addScriptTag({ content: axe });
  return page.evaluate(async () => {
    const run = (
      window as unknown as {
        /** The axe API that the script tag adds. */
        readonly axe: {
          /** Runs the rules on the document. */
          readonly run: (
            context: Document,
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
    const result = await run.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    return result.violations.map((violation) => ({
      rule: violation.id,
      impact: violation.impact ?? 'unknown',
      help: violation.help,
      count: violation.nodes.length,
      targets: violation.nodes.slice(0, 3).map((node) => node.target.map(String).join(' ')),
    }));
  });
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
    },
  });
  if (values.site === undefined) {
    console.error(
      'Usage: node scripts/check-site.ts --site <built site> [--out <folder>] [--deck <slides folder>] [--pages a.html,b.html]',
    );
    return 2;
  }
  const site = resolve(values.site);
  const out = resolve(values.out);
  mkdirSync(join(out, 'shots'), { recursive: true });
  mkdirSync(join(out, 'deck'), { recursive: true });
  const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
  const pages = values.pages === undefined ? pickPages(site) : values.pages.split(',');
  const server = await serveSite(site, { port: 0 });
  const browser = await chromium.launch(
    process.env['ALTJSDOC_CHROME'] === undefined
      ? { channel: 'chrome' }
      : { executablePath: process.env['ALTJSDOC_CHROME'] },
  );
  const results: IResult[] = [];
  try {
    for (const theme of THEMES) {
      for (const size of SIZES) {
        const context = await browser.newContext({
          viewport: { width: size.width, height: size.height },
          colorScheme: theme.colorScheme,
          reducedMotion: 'reduce',
        });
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
      }
    }
    const deck =
      values.deck === undefined
        ? new Map<string, string>()
        : await renderDeck(browser, resolve(values.deck), out);
    writeReview(out, results, deck);
  } finally {
    await browser.close();
    await server.close();
  }
  writeFileSync(join(out, 'report.json'), `${JSON.stringify(results, null, 2)}\n`);
  const failed = results.filter((result) => result.violations.length > 0 || result.overflow > 0);
  console.log(
    `\n${results.length - failed.length} of ${results.length} page views pass. Review: ${join(out, 'index.html')}`,
  );
  return failed.length > 0 ? 1 : 0;
}

process.exitCode = await main();
