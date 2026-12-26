/**
 * @fileoverview
 * @summary Merges two changes of the same file: the change of the user, and the change of the template.
 * @description
 * Both functions know the text from before the two changes, so they can tell who changed what:
 *
 * ```text
 *              +--> ours     the file of the user --+
 *   base ------+                                    +--> the result
 *              +--> theirs   the new template ------+
 * ```
 *
 * | The user  | The template | The result                                                         |
 * | --------- | ------------ | ------------------------------------------------------------------ |
 * | no change | a change     | the change of the template                                         |
 * | a change  | no change    | the change of the user                                             |
 * | a change  | the same one | the change                                                         |
 * | a change  | another one  | a conflict. {@linkcode mergeLines} keeps both, with the marks of git. {@linkcode mergeJson} keeps the value of the user, because a JSON file with marks is broken. |
 *
 * @example
 * Two changes at different places
 * ```ts
 * mergeLines('a\nb\nc', 'A\nb\nc', 'a\nb\nC').text; // 'A\nb\nC'
 * ```
 * @author MathAid
 */

import { isDeepStrictEqual } from 'node:util';

/**
 * @summary The names in the marks of a conflict.
 * @internal
 */
export const CONFLICT_MARKS = {
  /** Before the lines of the user. */
  ours: '<<<<<<< yours',
  /** Between the two. */
  middle: '=======',
  /** After the lines of the template. */
  theirs: '>>>>>>> template',
} as const;

/**
 * @summary The result of {@linkcode mergeLines}.
 * @internal
 */
export interface IMergedLines {
  /** The text. */
  readonly text: string;
  /** The number of conflicts. */
  readonly conflicts: number;
}

/**
 * @summary Finds the line of another text that each line of a text goes with: the longest common sequence.
 * @param {readonly string[]} from The lines.
 * @param {readonly string[]} to The lines of the other text.
 * @returns {Int32Array} The index in `to` for each line of `from`, or -1. The indexes only grow.
 */
function matchLines(from: readonly string[], to: readonly string[]): Int32Array {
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
function areSame(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((line, index) => line === b[index]);
}

/**
 * @summary Writes a part that both sides changed, with the marks of git.
 * @description The lines that both sides have at the start and at the end of the part are not in the conflict.
 * @param {readonly string[]} ours The lines of the user.
 * @param {readonly string[]} theirs The lines of the template.
 * @returns {string[]} The lines.
 */
function conflictLines(ours: readonly string[], theirs: readonly string[]): string[] {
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
 * @summary A value of a JSON file that both sides changed.
 * @internal
 */
export interface IJsonConflict {
  /** The keys that lead to the value, with a dot between them, such as `devDependencies.vite`. */
  readonly path: string;
  /** The value of the user as JSON, which stays. `undefined` when the user removed the key. */
  readonly ours?: string;
  /** The value of the template as JSON. `undefined` when the template does not have the key. */
  readonly theirs?: string;
}

/**
 * @summary The result of {@linkcode mergeJson}.
 * @internal
 */
export interface IMergedJson {
  /** The text. */
  readonly text: string;
  /** The values that both sides changed. */
  readonly conflicts: readonly IJsonConflict[];
}

/**
 * @summary Tells if a JSON value is an object with keys.
 * @param {unknown} value The value.
 * @returns {boolean} `true` for an object. An array is not one.
 */
function isObject(value: unknown): value is Record<string, unknown> {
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
 * @summary Returns the keys of two objects: the ones of the user in their order, and each new key after the key that is before it in the template.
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
function mergeValue(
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
function isSameJson(text: string, value: unknown): boolean {
  try {
    return isDeepStrictEqual(JSON.parse(text), value);
  } catch {
    return false;
  }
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
