/**
 * @fileoverview
 * @summary The helpers of the templates.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { escapeHtml } from '@tsdocurator/site';

import { FACTS } from './template.const.ts';
import type { IAppRecord } from './template.types.ts';

/**
 * @summary Writes the title of the docs for the language of a file.
 * @param {string} path The path of the file.
 * @param {string} title The title.
 * @returns {string} The title: HTML in a document, the inside of a string in a script, else as it is.
 */
export function titleIn(path: string, title: string): string {
  if (path.endsWith('.html')) {
    return escapeHtml(title);
  }
  return path.endsWith('.astro')
    ? JSON.stringify(title).slice(1, -1).replaceAll("'", "\\'")
    : title;
}

/**
 * @summary Makes the text of `.tsdocurator/app.json`.
 *
 * @example
 * Example 1: The record of a new project
 * ```ts
 * writeFileSync(join(app, APP_FILE), appRecordText({ framework: 'vue', values, files }));
 * ```
 *
 * @example
 * Example 2: Read the text again
 * ```ts
 * JSON.parse(appRecordText(record)).framework; // 'vue'
 * ```
 *
 * @param {IAppRecord} record The framework, the values and the files.
 * @returns {string} The text.
 *
 * @internal
 */
export function appRecordText({ framework, values, files }: IAppRecord): string {
  const record = {
    format: 1,
    note: 'tsdocurator made this project. "files" has the first copy of the template, for "tsdocurator upgrade-app". Commit this file, and do not change it.',
    framework,
    bundler: FACTS[framework].bundler,
    values,
    files,
  };
  return `${JSON.stringify(record, null, 2)}\n`;
}
