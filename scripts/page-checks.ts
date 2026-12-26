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

import { chromium, type Browser, type Page } from 'playwright-core';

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
 * @summary The argument of a Chrome that finds no Google Fonts. A page waits for their server, and only a check of the layout needs the fonts.
 * @type {string}
 */
export const NO_FONTS =
  '--host-resolver-rules=MAP fonts.googleapis.com ~NOTFOUND, MAP fonts.gstatic.com ~NOTFOUND';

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
