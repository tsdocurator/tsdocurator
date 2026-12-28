/**
 * @fileoverview
 * @summary The helpers of the globs of a workspace.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

/**
 * @summary Turns a workspace glob into a regular expression for a folder path.
 *
 * @description
 * The path is relative to the root, with `/` separators and no `/` at the start or the
 * end. A `./` at the start of the glob and a `/` at its end are removed first.
 *
 * @example
 * Example 1: One level
 * ```ts
 * globToRegExp('packages/*').test('packages/core'); // true
 * globToRegExp('packages/*').test('packages/core/sub'); // false
 * ```
 *
 * @example
 * Example 2: Any depth
 * ```ts
 * globToRegExp('**\/fixtures/**').test('a/fixtures/b/c'); // true
 * ```
 *
 * @param {string} glob The glob, without a `!` at the start.
 * @returns {RegExp} A regular expression that matches the whole path.
 *
 * @public
 */
export function globToRegExp(glob: string): RegExp {
  const clean = glob.replace(/^\.\//, '').replace(/\/+$/, '');
  let pattern = '';
  const parts = clean.split('/');
  parts.forEach((part, index) => {
    const last = index === parts.length - 1;
    if (part === '**') {
      // "**" matches any number of folders, so the separator after it is optional.
      pattern += last ? '.*' : '(?:.*/)?';
      return;
    }
    pattern += part
      .split('')
      .map((char) =>
        char === '*' ? '[^/]*' : char === '?' ? '[^/]' : char.replace(/[.+^${}()|[\]\\]/g, '\\$&'),
      )
      .join('');
    if (!last) {
      pattern += '/';
    }
  });
  return new RegExp(`^${pattern}$`);
}
