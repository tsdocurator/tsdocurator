/**
 * @fileoverview
 * @summary The helpers of the references.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { REFERENCE_SYNTAX } from '../doctree.const.ts';
import type { TReferenceSyntax } from '../doctree.types.ts';
import { CLOSERS, IDENTIFIER, OPENERS, URL_PATTERN } from './reference.const.ts';
import type { TReferenceParts } from './reference.types.ts';

/**
 * @summary Finds the offsets of a character outside quotes and nested parts.
 * @description
 * Parentheses, brackets, braces and angle brackets make nested parts, so the comma in
 * `Map<string, number>` is not at the top level. The `>` of an arrow (`=>`) does not close
 * a part. A backslash inside quotes escapes the next character. The function returns
 * `undefined` when a quote or a nested part is not closed.
 * @param {string} text The text to scan.
 * @param {string} chars The characters to find.
 * @returns {number[] | undefined} The offsets, in order, or `undefined`.
 */
export function topLevel(text: string, chars: string): number[] | undefined {
  const found: number[] = [];
  let depth = 0;
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] as string;
    if (quoted) {
      if (char === '\\') {
        index += 1;
      } else if (char === '"') {
        quoted = false;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (OPENERS.includes(char)) {
      depth += 1;
    } else if (CLOSERS.includes(char) && !(char === '>' && text[index - 1] === '=')) {
      depth -= 1;
      if (depth < 0) {
        return undefined;
      }
    } else if (depth === 0 && chars.includes(char)) {
      found.push(index);
    }
  }
  return quoted || depth !== 0 ? undefined : found;
}

/**
 * @summary Splits a text at a character outside quotes, brackets and parentheses.
 * @param {string} text The text to split.
 * @param {string} separator One character.
 * @returns {string[] | undefined} The parts, or `undefined` when the text is not balanced.
 */
export function splitTop(text: string, separator: string): string[] | undefined {
  const offsets = topLevel(text, separator);
  if (offsets === undefined) {
    return undefined;
  }
  const parts: string[] = [];
  let from = 0;
  for (const offset of offsets) {
    parts.push(text.slice(from, offset));
    from = offset + 1;
  }
  parts.push(text.slice(from));
  return parts;
}

/**
 * @summary Reads one name: an identifier or a quoted name.
 * @param {string} text The name as written.
 * @param {boolean} allowBrackets Accept a `[expression]` member name, kept with its brackets.
 * @returns {string | undefined} The name with no quotes, or `undefined` when it is not valid.
 */
export function readName(text: string, allowBrackets: boolean): string | undefined {
  const trimmed = text.trim();
  if (IDENTIFIER.test(trimmed)) {
    return trimmed;
  }
  if (allowBrackets && /^\[.+\]$/.test(trimmed)) {
    return trimmed;
  }
  if (/^"(?:[^"\\]|\\.)+"$/.test(trimmed)) {
    return trimmed.slice(1, -1).replace(/\\(.)/g, '$1');
  }
  return undefined;
}

/**
 * @summary Writes one name: as written when it is an identifier, else quoted.
 * @param {string} name The name.
 * @param {boolean} allowBrackets Keep a `[expression]` member name as it is.
 * @returns {string} The name in the Javadoc form.
 */
export function writeName(name: string, allowBrackets: boolean): string {
  if (IDENTIFIER.test(name) || (allowBrackets && /^\[.+\]$/.test(name))) {
    return name;
  }
  return `"${name.replace(/["\\]/g, '\\$&')}"`;
}

/**
 * @summary Reads a member with an optional parameter list, such as `enqueue(T, number)`.
 * @param {string} text The text after `#`.
 * @returns {Pick<TReferenceParts, 'member' | 'parameters'> | string} The member and its
 * parameter types, or a problem message.
 */
export function readMember(text: string): Pick<TReferenceParts, 'member' | 'parameters'> | string {
  let nameText = text;
  let parameters: string[] | undefined;
  const start = text.indexOf('(');
  if (start >= 0) {
    const inside = text.slice(start + 1, -1);
    const parts = inside.trim() === '' ? [] : splitTop(inside, ',');
    if (start === 0 || !text.endsWith(')') || parts === undefined) {
      return `The parameter list of "${text}" is not valid.`;
    }
    nameText = text.slice(0, start);
    parameters = parts.map((part) => part.trim());
  }
  const member = readName(nameText, true);
  if (member === undefined) {
    return `The member name "${nameText}" is not a name.`;
  }
  return parameters === undefined ? { member } : { member, parameters };
}

/**
 * @summary Tells which syntax a reference text uses.
 * @param {string} text The reference.
 * @returns {TReferenceSyntax} The syntax.
 */
export function syntaxOf(text: string): TReferenceSyntax {
  if (URL_PATTERN.test(text)) {
    return REFERENCE_SYNTAX.URL;
  }
  if (text.startsWith('module:') || (topLevel(text, '~')?.length ?? 0) > 0) {
    return REFERENCE_SYNTAX.JSDOC;
  }
  if ((topLevel(text, '!')?.length ?? 0) > 0) {
    return REFERENCE_SYNTAX.TSDOC;
  }
  return REFERENCE_SYNTAX.JAVADOC;
}
