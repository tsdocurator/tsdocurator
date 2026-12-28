/**
 * @fileoverview
 * @summary The helpers of the upgrade of a framework project.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { CONFLICT_MARKS, mergeJson, mergeLines } from '../merge/index.ts';
import type { IFileChange } from './upgrade.types.ts';

/**
 * @summary Merges the changes of a file that the user and the template changed.
 * @param {string} path The path.
 * @param {string} base The text of the template before. A file that the project did not get from the template has `''`.
 * @param {string} ours The text of the user.
 * @param {string} theirs The text of the template of today.
 * @returns {IFileChange} The file.
 */
function mergeFile(path: string, base: string, ours: string, theirs: string): IFileChange {
  const json = path.endsWith('.json') ? mergeJson(base || '{}', ours, theirs) : undefined;
  if (json !== undefined) {
    const notes = json.conflicts.map(
      (each) =>
        `"${each.path}": you ${each.ours === undefined ? 'removed it' : `have ${each.ours}`}, and the template ${each.theirs === undefined ? 'removed it' : `has ${each.theirs}`}. Your change stays.`,
    );
    return { path, state: notes.length > 0 ? 'conflict' : 'merged', notes, text: json.text };
  }
  const { text, conflicts } = mergeLines(base, ours, theirs);
  return {
    path,
    state: conflicts > 0 ? 'conflict' : 'merged',
    notes:
      conflicts > 0
        ? [
            `${conflicts === 1 ? 'One place has' : `${conflicts} places have`} your change and the change of the template. Look for "${CONFLICT_MARKS.ours}".`,
          ]
        : [],
    text,
  };
}

/**
 * @summary Finds what must happen to a file.
 * @param {string} path The path, relative to the project.
 * @param {string | undefined} base The text of the template before.
 * @param {string | undefined} found The text of the user.
 * @param {string | undefined} theirs The text of the template of today.
 * @returns {IFileChange | undefined} The change, or `undefined` when there is nothing to do or to say.
 */
export function changeOf(
  path: string,
  base: string | undefined,
  found: string | undefined,
  theirs: string | undefined,
): IFileChange | undefined {
  // Git can change the line breaks, and that is no change of the user. The file keeps its own.
  const isWindows = found?.includes('\r\n') === true;
  const ours = found?.replace(/\r\n/g, '\n');
  if (base === theirs || ours === theirs) {
    return undefined;
  }
  if (ours === undefined) {
    return base === undefined && theirs !== undefined
      ? { path, state: 'added', notes: [], text: theirs }
      : { path, state: 'kept', notes: ['You removed it, and the template has a change in it.'] };
  }
  if (theirs === undefined) {
    return ours === base
      ? { path, state: 'removed', notes: [], text: null }
      : {
          path,
          state: 'kept',
          notes: ['The template does not have it any more. It has a change of yours.'],
        };
  }
  const change: IFileChange =
    ours === base
      ? { path, state: 'updated', notes: [], text: theirs }
      : mergeFile(path, base ?? '', ours, theirs);
  return isWindows && typeof change.text === 'string'
    ? { ...change, text: change.text.replace(/\n/g, '\r\n') }
    : change;
}

/**
 * @summary Tells if a path of the record stays in the project.
 * @param {string} path The path.
 * @returns {boolean} `false` for an absolute path, or for a path with `..`.
 */
export function isInside(path: string): boolean {
  return !/^[/\\]|^[a-z]:|(?:^|[/\\])\.\.(?:[/\\]|$)/i.test(path);
}
