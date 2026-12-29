/**
 * @fileoverview
 * @summary Brings the changes of a newer template into a framework project, and keeps the changes of the user (R-38).
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { join, resolve } from 'node:path';
import { APP_FILE } from '@tsdocurator/workspace';
import { readTextFile, removeFile, writeTextFile } from '../app.io.ts';
import { appRecordText, readAppRecord, templateFiles } from '../template/index.ts';
import type { IAppRecord } from '../template/template.types.ts';
import type { IUpgradedFile } from './upgrade.types.ts';
import { changeOf, isInside } from './upgrade.utils.ts';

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
 * cannot be read stays as it is. It never loses a change of the user. A file or a value that both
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
 * @throws {AppRecordError} When the folder has no record of its template.
 * @throws {Error} When a file cannot be read or written: the error of the system.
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
    ([path, [base, next]]) => changeOf(path, base, readTextFile(join(folder, path)), next) ?? [],
  );
  for (const { path, text } of changes) {
    const target = join(folder, path);
    if (text === null) {
      removeFile(target);
    } else if (text !== undefined) {
      writeTextFile(target, text);
    }
  }
  const files = Object.fromEntries(templateFiles(record.framework, record.values));
  writeTextFile(join(folder, APP_FILE), appRecordText({ ...record, files }));
  return changes.map(({ path, state, notes }) => ({ path, state, notes }));
}
