/**
 * @fileoverview
 * @summary The validators of the tags.
 * @description
 * They have no I/O. A check that finds a problem says what to change.
 * @author MathAid
 */

import type { TTagStandard, TTagSyntax } from '../doctree.types.ts';
import { STANDARDS, SYNTAXES } from './tags.const.ts';

/**
 * @summary Finds every problem in a value that should be a tag definition.
 *
 * @description
 * The function checks that `name` is a tag name with no `@`, that `syntax` is a
 * {@linkcode TTagSyntax}, that `placements` lists `block` or `inline` or both, that
 * `standards` lists known standards, and that `canonical`, when it is there, is a name.
 * It returns one message for each problem, or an empty array. It does not throw.
 *
 * The plugin checks call this function for each definition of a `tag` hook.
 *
 * @example
 * Example 1: A valid definition
 * ```ts
 * validateTagDefinition({ name: 'route', syntax: 'text', placements: ['block'], standards: ['custom'] }); // []
 * ```
 *
 * @example
 * Example 2: A name with "@"
 * ```ts
 * validateTagDefinition({ name: '@route', syntax: 'text', placements: ['block'], standards: [] });
 * // ['The tag name "@route" is not valid. Write it with no "@", for example "route".']
 * ```
 *
 * @param {unknown} value The value to examine.
 * @returns {string[]} The problems. Empty when `value` is valid.
 *
 * @public
 */
export function validateTagDefinition(value: unknown): string[] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return ['The tag definition is not an object.'];
  }
  const { name, syntax, placements, standards, canonical } = value as Record<string, unknown>;
  const problems: string[] = [];
  const validName = (text: unknown): boolean =>
    typeof text === 'string' && /^[A-Za-z][\w-]*$/.test(text);
  if (!validName(name)) {
    problems.push(
      `The tag name ${JSON.stringify(name)} is not valid. Write it with no "@", for example "route".`,
    );
  }
  if (!SYNTAXES.includes(syntax as TTagSyntax)) {
    problems.push(
      `The syntax ${JSON.stringify(syntax)} is not known. Use one of: ${SYNTAXES.join(', ')}.`,
    );
  }
  if (
    !Array.isArray(placements) ||
    placements.length === 0 ||
    !placements.every((placement) => placement === 'block' || placement === 'inline')
  ) {
    problems.push('"placements" must list "block", "inline" or both.');
  }
  if (
    !Array.isArray(standards) ||
    !standards.every((standard) => STANDARDS.includes(standard as TTagStandard))
  ) {
    problems.push(`"standards" must list only: ${STANDARDS.join(', ')}.`);
  }
  if (canonical !== undefined && !validName(canonical)) {
    problems.push(`The main tag ${JSON.stringify(canonical)} is not a valid tag name.`);
  }
  return problems;
}
