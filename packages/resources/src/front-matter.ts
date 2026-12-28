/**
 * @fileoverview
 * @summary Splits a Markdown file into its YAML front matter and its body.
 * @description
 * Front matter is a YAML block between two `---` lines at the start of the file:
 *
 * ```text
 *   ---
 *   title: Getting started
 *   type: tutorial
 *   ---
 *   # Getting started
 * ```
 *
 * The values are kept as JSON values, so they can go into the model.
 *
 * @example
 * Read the type of a resource
 * ```ts
 * splitFrontMatter(text).meta['type']; // 'tutorial'
 * ```
 * @author MathAid
 */

import type { TJsonValue } from '@tsdocurator/core/model';
import { parse } from 'yaml';

/**
 * @summary A Markdown file, split into its front matter and its body.
 * @public
 */
export interface IFrontMatter {
  /** The values of the front matter, or an empty object. */
  readonly meta: Readonly<Record<string, TJsonValue>>;
  /** The text after the front matter. */
  readonly body: string;
  /** The line of the file where the body starts, from 1. */
  readonly bodyLine: number;
  /** The problem of the front matter, when its YAML is not valid or is not a map. */
  readonly problem?: string;
}

/**
 * @summary Turns a YAML value into a JSON value: dates become ISO strings, other values that JSON has no form for are left out.
 * @param {unknown} value The YAML value.
 * @returns {TJsonValue | undefined} The JSON value.
 */
function toJson(value: unknown): TJsonValue | undefined {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined;
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? undefined : value.toISOString().slice(0, 10);
  }
  if (Array.isArray(value)) {
    return value.map(toJson).filter((each): each is TJsonValue => each !== undefined);
  }
  if (typeof value === 'object') {
    const out: Record<string, TJsonValue> = {};
    for (const [key, each] of Object.entries(value as Record<string, unknown>)) {
      const json = toJson(each);
      if (json !== undefined) {
        out[key] = json;
      }
    }
    return out;
  }
  return undefined;
}

/**
 * @summary Splits a Markdown file into its front matter and its body.
 *
 * @description
 * The front matter starts on the first line with `---` and ends at the next line that is
 * `---` or `...`. A byte order mark before it is removed. With no front matter, the whole
 * text is the body. A front matter that is not valid YAML, or that is not a map, gives an
 * empty `meta` and a `problem`; the body still starts after it.
 *
 * @example
 * Example 1: A file with front matter
 * ```ts
 * splitFrontMatter('---\ntitle: Start\n---\n# Start\n');
 * // { meta: { title: 'Start' }, body: '# Start\n', bodyLine: 4 }
 * ```
 *
 * @example
 * Example 2: A file with none
 * ```ts
 * splitFrontMatter('# Start\n').bodyLine; // 1
 * ```
 *
 * @param {string} text The text of the file.
 * @returns {IFrontMatter} The values, the body and where it starts.
 *
 * @public
 */
export function splitFrontMatter(text: string): IFrontMatter {
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const match = /^---[ \t]*\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(source);
  if (match === null) {
    return { meta: {}, body: source, bodyLine: 1 };
  }
  const body = source.slice(match[0].length);
  const bodyLine = match[0].split('\n').length - (match[0].endsWith('\n') ? 0 : 1);
  let value: unknown;
  try {
    value = parse(match[1] ?? '');
  } catch (error) {
    return { meta: {}, body, bodyLine, problem: (error as Error).message };
  }
  if (value === null || value === undefined) {
    return { meta: {}, body, bodyLine };
  }
  const meta = toJson(value);
  if (meta === null || typeof meta !== 'object' || Array.isArray(meta)) {
    return {
      meta: {},
      body,
      bodyLine,
      problem: 'The front matter is not a map of names to values.',
    };
  }
  return { meta: meta as Record<string, TJsonValue>, body, bodyLine };
}
