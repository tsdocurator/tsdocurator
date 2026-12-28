/**
 * @fileoverview
 * @summary Merges two changes of the same file: the change of the user, and the change of the template.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type { IJsonConflict, IMergedJson, IMergedLines } from './merge.types.ts';
import {
  areSame,
  conflictLines,
  isObject,
  isSameJson,
  matchLines,
  mergeValue,
} from './merge.utils.ts';

/**
 * @summary Merges two changes of a text, line by line.
 *
 * @description
 * The lines that all three texts have cut the texts into parts. Each part has a result of its own
 * (see the table of this file).
 *
 * @example
 * Example 1: Two changes at different places
 * ```ts
 * mergeLines('a\nb\nc', 'A\nb\nc', 'a\nb\nC'); // { text: 'A\nb\nC', conflicts: 0 }
 * ```
 *
 * @example
 * Example 2: Two changes of the same line
 * ```ts
 * mergeLines('a', 'mine', 'new').text;
 * // '<<<<<<< yours\nmine\n=======\nnew\n>>>>>>> template'
 * ```
 *
 * @param {string} base The text before the two changes, with `\n` line breaks.
 * @param {string} ours The text of the user.
 * @param {string} theirs The text of the template.
 * @returns {IMergedLines} The text, and the number of conflicts.
 *
 * @internal
 */
export function mergeLines(base: string, ours: string, theirs: string): IMergedLines {
  const [before, mine, other] = [base, ours, theirs].map((text) => text.split('\n')) as [
    string[],
    string[],
    string[],
  ];
  const inMine = matchLines(before, mine);
  const inOther = matchLines(before, other);
  const lines: string[] = [];
  let conflicts = 0;
  let [from, mineFrom, otherFrom] = [0, 0, 0];
  const add = (to: number, mineTo: number, otherTo: number): void => {
    const old = before.slice(from, to);
    const own = mine.slice(mineFrom, mineTo);
    const next = other.slice(otherFrom, otherTo);
    if (areSame(own, old)) {
      lines.push(...next);
    } else if (areSame(next, old) || areSame(own, next)) {
      lines.push(...own);
    } else {
      conflicts += 1;
      lines.push(...conflictLines(own, next));
    }
  };
  for (const [index, line] of before.entries()) {
    const [mineAt, otherAt] = [inMine[index] as number, inOther[index] as number];
    if (mineAt >= 0 && otherAt >= 0) {
      add(index, mineAt, otherAt);
      lines.push(line);
      [from, mineFrom, otherFrom] = [index + 1, mineAt + 1, otherAt + 1];
    }
  }
  add(before.length, mine.length, other.length);
  return { text: lines.join('\n'), conflicts };
}

/**
 * @summary Merges two changes of a JSON file, key by key.
 *
 * @description
 * A new dependency of the user and a new version of the template are often on lines that touch.
 * They are different keys, so they are no conflict here. For a real conflict, the value of the
 * user stays, because a `package.json` with the marks of git does not work.
 *
 * @example
 * Example 1: A dependency of the user, and a new version of the template
 * ```ts
 * mergeJson('{"a":1}', '{"a":1,"mine":1}', '{"a":2}')?.text; // '{\n  "a": 2,\n  "mine": 1\n}'
 * ```
 *
 * @example
 * Example 2: Both changed the same value
 * ```ts
 * mergeJson('{"a":1}', '{"a":5}', '{"a":2}')?.conflicts; // [{ path: 'a', ours: '5', theirs: '2' }]
 * ```
 *
 * @param {string} base The text before the two changes.
 * @param {string} ours The text of the user.
 * @param {string} theirs The text of the template.
 * @returns {IMergedJson | undefined} The text and the conflicts, or `undefined` when a text is no JSON object, such as a file with comments.
 *
 * @internal
 */
export function mergeJson(base: string, ours: string, theirs: string): IMergedJson | undefined {
  let values: unknown[];
  try {
    values = [base, ours, theirs].map((text) => JSON.parse(text) as unknown);
  } catch {
    return undefined;
  }
  if (!values.every(isObject)) {
    return undefined;
  }
  const conflicts: IJsonConflict[] = [];
  const merged = mergeValue(values as unknown as [unknown, unknown, unknown], '', conflicts);
  // The lines keep the format of the user, such as a list on one line. They must say the same.
  const lines = mergeLines(base, ours, theirs);
  if (lines.conflicts === 0 && isSameJson(lines.text, merged)) {
    return { text: lines.text, conflicts };
  }
  const indent = /^[ \t]+(?=")/m.exec(ours)?.[0] ?? 2;
  const end = /\n$/.test(ours) ? '\n' : '';
  return { text: `${JSON.stringify(merged, null, indent)}${end}`, conflicts };
}
