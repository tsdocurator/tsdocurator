/**
 * @fileoverview
 * @summary Plans the path of every page, and makes relative URLs between pages.
 * @description
 * Every page of the site has a path in the output folder. This file decides those paths
 * and the anchors of members:
 *
 * ```text
 *   module page   <version>/<locale>/api/<module id>/index.html
 *   symbol page   <version>/<locale>/api/<module id>/<file name>.html
 *   member        anchor on the page of its top-level symbol: ...PriorityQueue.html#peek
 * ```
 *
 * File names are safe on every file system (R-10): characters outside letters, digits,
 * `.`, `_`, `$` and `-` are encoded, Windows device names get a `_` before them, and two
 * names that differ only by case get different files. Links between pages are relative,
 * so the site works from disk and under any base path (R-17).
 *
 * @example
 * The URL from one page to another
 * ```ts
 * relativeUrl('1.0.0/en/api/@fx/lib/index.html', '1.0.0/en/api/@fx/lib/PriorityQueue.html'); // 'PriorityQueue.html'
 * ```
 * @author MathAid
 */

/**
 * @summary The Windows device names that cannot be file names, with any extension.
 * @type {RegExp}
 */
const RESERVED = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\..*)?$/i;

/**
 * @summary Makes a file name from a symbol name that is safe on every file system.
 *
 * @description
 * The function keeps letters, digits, `.`, `_`, `$` and `-`, and encodes every other
 * character as `~` and its code point in hexadecimal. A Windows device name, such as
 * `con`, gets a `_` before it. When `used` already has a name that differs only by case,
 * the function adds `~2`, `~3` and so on, so pages do not overwrite each other on a
 * case-insensitive file system. It adds the new name to `used`.
 *
 * @example
 * Example 1: Names that need encoding
 * ```ts
 * fileNameFor('"#heap"', new Set()); // '~22~23heap~22'
 * fileNameFor('con', new Set());     // '_con'
 * ```
 *
 * @example
 * Example 2: Names that differ only by case
 * ```ts
 * const used = new Set<string>();
 * fileNameFor('Foo', used); // 'Foo'
 * fileNameFor('foo', used); // 'foo~2'
 * ```
 *
 * @param {string} name The symbol name, for example `text.padStart`.
 * @param {Set<string>} used The names in the same folder so far, in lower case. The function adds to it.
 * @returns {string} The file name, with no extension.
 *
 * @public
 */
export function fileNameFor(name: string, used: Set<string>): string {
  let safe = [...name]
    .map((char) => (/[A-Za-z0-9._$-]/.test(char) ? char : `~${char.codePointAt(0)?.toString(16)}`))
    .join('');
  if (safe === '' || RESERVED.test(safe)) {
    safe = `_${safe}`;
  }
  let unique = safe;
  for (let count = 2; used.has(unique.toLowerCase()); count += 1) {
    unique = `${safe}~${count}`;
  }
  used.add(unique.toLowerCase());
  return unique;
}

/**
 * @summary Makes the folder of a module page from a module id.
 * @description
 * Each part of the id is made safe with the same encoding as {@linkcode fileNameFor}, but
 * without the case check: module ids are already unique.
 * @param {string} moduleId The module id, for example `@fx/lib/collections` or `@fx/lib/src/a.ts`.
 * @returns {string} The folder, relative to the `api` folder, for example `@fx/lib/collections`.
 * @public
 */
export function moduleFolder(moduleId: string): string {
  return moduleId
    .replace(/\/$/, '')
    .split('/')
    .map((part) => {
      const safe = [...part]
        .map((char) =>
          /[A-Za-z0-9._@$-]/.test(char) ? char : `~${char.codePointAt(0)?.toString(16)}`,
        )
        .join('');
      return RESERVED.test(safe) ? `_${safe}` : safe;
    })
    .join('/');
}

/**
 * @summary Makes the anchor of a member from the part of its reference after the top-level symbol.
 * @description
 * `#peek` gives `peek`. A static member, such as `.create`, keeps its `.`, so a static and
 * an instance member of the same name get different anchors. Quotes are removed, so
 * `#"#heap"` gives `#heap`.
 * @param {string} tail The part of the reference after the top-level symbol, for example `#peek`.
 * @returns {string} The anchor, with no `#` before it.
 * @public
 */
export function anchorFor(tail: string): string {
  // The quotes of a computed or private name, such as `"#heap"`, are not part of the anchor.
  const text = (tail.startsWith('#') ? tail.slice(1) : tail).replace(/"/g, '');
  return [...text]
    .map((char) => (/[A-Za-z0-9._$#-]/.test(char) ? char : `~${char.codePointAt(0)?.toString(16)}`))
    .join('');
}

/**
 * @summary Makes the relative URL from one page to another file of the site.
 *
 * @description
 * Both paths are relative to the output folder, with `/` separators. The result goes up
 * from the folder of `from` and down to `to`, so it works from disk and under any base
 * path. A fragment in `to` is kept.
 *
 * @example
 * Example 1: A page in a parent folder
 * ```ts
 * relativeUrl('1.0.0/en/api/@fx/lib/collections/index.html', '1.0.0/en/index.html'); // '../../../../index.html'
 * ```
 *
 * @example
 * Example 2: A member anchor
 * ```ts
 * relativeUrl('a/x.html', 'a/b/Queue.html#peek'); // 'b/Queue.html#peek'
 * ```
 *
 * @param {string} from The path of the page that has the link.
 * @param {string} to The path of the target, with an optional fragment.
 * @returns {string} The relative URL.
 *
 * @public
 */
export function relativeUrl(from: string, to: string): string {
  const fromParts = from.split('/').slice(0, -1);
  const toParts = to.split('/');
  let shared = 0;
  while (
    shared < fromParts.length &&
    shared < toParts.length - 1 &&
    fromParts[shared] === toParts[shared]
  ) {
    shared += 1;
  }
  const up = fromParts.slice(shared).map(() => '..');
  return [...up, ...toParts.slice(shared)].join('/');
}
