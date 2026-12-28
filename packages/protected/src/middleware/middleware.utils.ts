/**
 * @fileoverview
 * @summary The helpers of the handler of protected files.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

/**
 * @summary Returns the path of a request in the folder.
 * @param {string | undefined} url The URL of the request.
 * @param {string} prefix The start of the paths of the server, with a `/` at its end.
 * @returns {string | undefined} The path, or `undefined` for a path that no site has: another prefix, a hidden file, or a step out of the folder.
 */
export function pathOf(url: string | undefined, prefix: string): string | undefined {
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(url ?? '/', 'http://localhost').pathname);
  } catch {
    return undefined;
  }
  if (!pathname.startsWith(prefix)) {
    return undefined;
  }
  const path = pathname.slice(prefix.length);
  // No control character, no `\`, no drive, and no part that starts with a dot.
  // eslint-disable-next-line no-control-regex
  return /[\u0000-\u001f\\:]|(?:^|\/)(?:\.|\/|$)/.test(path) ? undefined : path;
}
