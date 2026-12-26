/**
 * @fileoverview
 * @summary Brings the changes of a newer template into a framework project, and keeps the changes of the user (R-38).
 * @description
 * The project keeps the first copy of its template in `.tsdocurator/app.json`. So each file has
 * three texts, and the function can tell who changed what:
 *
 * ```text
 *   .tsdocurator/app.json   the template before    --+
 *   the file                what the user has        +--> merge.ts --> the file
 *   templates/              the template of today  --+
 * ```
 *
 * | The user            | The template     | The project gets                                    |
 * | ------------------- | ---------------- | --------------------------------------------------- |
 * | did not change it   | changed it       | the new text (`updated`)                            |
 * | changed it          | changed it       | both changes (`merged`), or a `conflict`            |
 * | removed it          | changed it       | nothing: the file stays away (`kept`)               |
 * | did not change it   | removed it       | nothing: the file goes away (`removed`)             |
 * | changed it          | removed it       | the file stays (`kept`)                             |
 * | has no such file    | has a new file   | the new file (`added`)                              |
 *
 * The generated zone is not a part of the template. `writeZone` writes it.
 * @author MathAid
 */

import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { APP_FILE } from '@tsdocurator/workspace';

import { CONFLICT_MARKS, mergeJson, mergeLines } from './merge.ts';
import { appRecordText, readAppRecord, templateFiles, type IAppRecord } from './template.ts';

/**
 * @summary What happened to one file of a project.
 * @public
 */
export interface IUpgradedFile {
  /** The path, relative to the project. */
  readonly path: string;
  /** What happened. The table of `upgrade.ts` explains each value. */
  readonly state: 'updated' | 'merged' | 'added' | 'removed' | 'kept' | 'conflict';
  /** What the user must know or do, for `kept` and `conflict`. */
  readonly notes: readonly string[];
}

/**
 * @summary A file of the project, with the text that it gets.
 */
interface IFileChange extends IUpgradedFile {
  /** The new text. `null` removes the file, and `undefined` leaves it as it is. */
  readonly text?: string | null;
}

/**
 * @summary Reads a file of the project.
 * @param {string} path The path.
 * @returns {string | undefined} The text, or `undefined` when there is no such file.
 */
function textOf(path: string): string | undefined {
  return statSync(path, { throwIfNoEntry: false }) === undefined
    ? undefined
    : readFileSync(path, 'utf8');
}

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
function changeOf(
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
function isInside(path: string): boolean {
  return !/^[/\\]|^[a-z]:|(?:^|[/\\])\.\.(?:[/\\]|$)/i.test(path);
}

/**
 * @summary Finds the files that the template of today changes.
 * @param {IAppRecord} record What the project keeps about its template.
 * @returns {ReadonlyMap<string, readonly [base: string | undefined, next: string | undefined]>} The text of the template before and of today, by path.
 */
function changedTemplate(
  record: IAppRecord,
): ReadonlyMap<string, readonly [base: string | undefined, next: string | undefined]> {
  const next = templateFiles(record.framework, record.values);
  const base = new Map(Object.entries(record.files).filter(([path]) => isInside(path)));
  return new Map(
    [...new Set([...base.keys(), ...next.keys()])]
      .sort()
      .map((path) => [path, [base.get(path), next.get(path)] as const] as const)
      .filter(([, [before, after]]) => before !== after),
  );
}

/**
 * @summary Tells if tsdocurator has a newer template for a project.
 *
 * @example
 * Example 1: A project that `createApp` just made
 * ```ts
 * hasNewTemplate('/repo/docs-app'); // false
 * ```
 *
 * @example
 * Example 2: Say it to the user after a build
 * ```ts
 * if (hasNewTemplate(app)) console.warn('Run "tsdocurator upgrade-app".');
 * ```
 *
 * @param {string} app The folder of the project.
 * @returns {boolean} `true` when `upgradeApp` has something to do. `false` also for a project whose record cannot be read.
 *
 * @public
 */
export function hasNewTemplate(app: string): boolean {
  try {
    return changedTemplate(readAppRecord(app)).size > 0;
  } catch {
    return false;
  }
}

/**
 * @summary Brings the changes of a newer template into a framework project.
 *
 * @description
 * The function merges every file before it writes the first one, so a project with a file that
 * cannot be read stays as it is. It never loses a change of the user: a file or a value that both
 * sides changed is a `conflict`, and both changes are in the file or in the notes. The new first
 * copy is the last file, so a second call has nothing to do.
 *
 * @example
 * Example 1: Say what happened
 * ```ts
 * for (const { path, state } of upgradeApp('/repo/docs-app')) console.log(state, path);
 * ```
 *
 * @example
 * Example 2: Find the files that need a decision
 * ```ts
 * const conflicts = upgradeApp(app).filter(({ state }) => state === 'conflict');
 * ```
 *
 * @param {string} app The folder of the project.
 * @returns {IUpgradedFile[]} The files with a change, by path. Empty when the template is the same.
 *
 * @throws {Error} When the folder has no record of its template, or when a file cannot be read or written.
 *
 * @public
 */
export function upgradeApp(app: string): IUpgradedFile[] {
  const folder = resolve(app);
  const record = readAppRecord(folder);
  const template = changedTemplate(record);
  if (template.size === 0) {
    return [];
  }
  const changes = [...template].flatMap(
    ([path, [base, next]]) => changeOf(path, base, textOf(join(folder, path)), next) ?? [],
  );
  for (const { path, text } of changes) {
    const target = join(folder, path);
    if (text === null) {
      rmSync(target);
    } else if (text !== undefined) {
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, text);
    }
  }
  const files = Object.fromEntries(templateFiles(record.framework, record.values));
  writeFileSync(join(folder, APP_FILE), appRecordText({ ...record, files }));
  return changes.map(({ path, state, notes }) => ({ path, state, notes }));
}
