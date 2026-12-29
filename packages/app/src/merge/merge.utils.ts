/**
 * @fileoverview
 * @summary The helpers of the merge of two changes.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { isDeepStrictEqual } from 'node:util';

import { CONFLICT_MARKS } from './merge.const.ts';
import type { IJsonConflict } from './merge.types.ts';

/**
 * @summary Finds the line of another text that each line of a text goes with: the longest common sequence.
 * @param {readonly string[]} from The lines.
 * @param {readonly string[]} to The lines of the other text.
 * @returns {Int32Array} The index in `to` for each line of `from`, or -1. The indexes only grow.
 */
export function matchLines(from: readonly string[], to: readonly string[]): Int32Array {
  const matches = new Int32Array(from.length).fill(-1);
  let start = 0;
  while (start < from.length && start < to.length && from[start] === to[start]) {
    matches[start] = start;
    start += 1;
  }
  let end = 0;
  while (
    end < from.length - start &&
    end < to.length - start &&
    from[from.length - 1 - end] === to[to.length - 1 - end]
  ) {
    matches[from.length - 1 - end] = to.length - 1 - end;
    end += 1;
  }
  const rows = from.length - start - end;
  const width = to.length - start - end + 1;
  // lengths[row * width + column]: the length of the common sequence of the rest of both texts.
  const lengths = new Uint32Array((rows + 1) * width);
  for (let row = rows - 1; row >= 0; row -= 1) {
    for (let column = width - 2; column >= 0; column -= 1) {
      lengths[row * width + column] =
        from[start + row] === to[start + column]
          ? (lengths[(row + 1) * width + column + 1] as number) + 1
          : Math.max(
              lengths[(row + 1) * width + column] as number,
              lengths[row * width + column + 1] as number,
            );
    }
  }
  for (let row = 0, column = 0; row < rows && column < width - 1;) {
    if (from[start + row] === to[start + column]) {
      matches[start + row] = start + column;
      row += 1;
      column += 1;
    } else if (
      (lengths[(row + 1) * width + column] as number) >=
      (lengths[row * width + column + 1] as number)
    ) {
      row += 1;
    } else {
      column += 1;
    }
  }
  return matches;
}

/**
 * @summary Tells if two parts have the same lines.
 * @param {readonly string[]} a The lines.
 * @param {readonly string[]} b The other lines.
 * @returns {boolean} `true` when they are the same.
 */
export function areSame(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((line, index) => line === b[index]);
}

/**
 * @summary Writes a part that both sides changed, with the marks of git.
 * @description
 * The lines that both sides have at the start and at the end of the part are not in the conflict.
 * @param {readonly string[]} ours The lines of the user.
 * @param {readonly string[]} theirs The lines of the template.
 * @returns {string[]} The lines.
 */
export function conflictLines(ours: readonly string[], theirs: readonly string[]): string[] {
  const shorter = Math.min(ours.length, theirs.length);
  let start = 0;
  while (start < shorter && ours[start] === theirs[start]) {
    start += 1;
  }
  let end = 0;
  while (end < shorter - start && ours.at(-1 - end) === theirs.at(-1 - end)) {
    end += 1;
  }
  return [
    ...ours.slice(0, start),
    CONFLICT_MARKS.ours,
    ...ours.slice(start, ours.length - end),
    CONFLICT_MARKS.middle,
    ...theirs.slice(start, theirs.length - end),
    CONFLICT_MARKS.theirs,
    ...ours.slice(ours.length - end),
  ];
}

/**
 * @summary Tells if a JSON value is an object with keys.
 * @param {unknown} value The value.
 * @returns {boolean} `true` for an object. An array is not one.
 */
export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * @summary Returns the value of a key, and never one of the prototype.
 * @param {Record<string, unknown>} object The object.
 * @param {string} key The key.
 * @returns {unknown} The value, or `undefined`.
 */
function valueOf(object: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(object, key) ? object[key] : undefined;
}

/**
 * @summary Returns the keys of two objects. The keys of the user keep their order. Each new key
 * goes after the key that is before it in the template.
 * @param {Record<string, unknown>} ours The object of the user.
 * @param {Record<string, unknown>} theirs The object of the template.
 * @returns {string[]} The keys.
 */
function keysOf(ours: Record<string, unknown>, theirs: Record<string, unknown>): string[] {
  const keys = Object.keys(ours);
  let before = -1;
  for (const key of Object.keys(theirs)) {
    const at = keys.indexOf(key);
    if (at < 0) {
      keys.splice(before + 1, 0, key);
      before += 1;
    } else {
      before = at;
    }
  }
  return keys;
}

/**
 * @summary Merges two changes of a JSON value.
 * @param {readonly [base: unknown, ours: unknown, theirs: unknown]} values The three values. `undefined` is a key that is not there.
 * @param {string} path The keys that lead to the value.
 * @param {IJsonConflict[]} conflicts Gets the values that both sides changed.
 * @returns {unknown} The value, or `undefined` for a key that must go.
 */
export function mergeValue(
  [base, ours, theirs]: readonly [base: unknown, ours: unknown, theirs: unknown],
  path: string,
  conflicts: IJsonConflict[],
): unknown {
  if (isDeepStrictEqual(ours, theirs) || isDeepStrictEqual(base, theirs)) {
    return ours;
  }
  if (isDeepStrictEqual(base, ours)) {
    return theirs;
  }
  if (isObject(ours) && isObject(theirs)) {
    const before = isObject(base) ? base : {};
    return Object.fromEntries(
      keysOf(ours, theirs)
        .map((key) => {
          const values = [valueOf(before, key), valueOf(ours, key), valueOf(theirs, key)] as const;
          return [key, mergeValue(values, path === '' ? key : `${path}.${key}`, conflicts)];
        })
        .filter(([, value]) => value !== undefined),
    );
  }
  conflicts.push({
    path,
    ...(ours === undefined ? {} : { ours: JSON.stringify(ours) }),
    ...(theirs === undefined ? {} : { theirs: JSON.stringify(theirs) }),
  });
  return ours;
}

/**
 * @summary Tells if a text is the JSON of a value.
 * @param {string} text The text. It can be no JSON.
 * @param {unknown} value The value.
 * @returns {boolean} `true` when the text has the value.
 */
export function isSameJson(text: string, value: unknown): boolean {
  try {
    return isDeepStrictEqual(JSON.parse(text), value);
  } catch {
    return false;
  }
}
