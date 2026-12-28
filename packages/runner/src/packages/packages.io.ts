/**
 * @fileoverview
 * @summary The I/O of the packages of a workspace.
 * @description
 * Only this file of the module reads or changes something outside the process.
 * @author MathAid
 */

import { join } from 'node:path';

import { folderEntries } from '@tsdocurator/workspace';

/**
 * @summary Lists the source files of a folder, with no tests and no declarations.
 * @param {string} folder The folder.
 * @param {string} prefix The start of each path of the result.
 * @returns {string[]} The files, relative to the project folder.
 */
export function sourceFiles(folder: string, prefix: string): string[] {
  let names;
  try {
    names = folderEntries(folder);
  } catch {
    return [];
  }
  return names.flatMap((entry) => {
    const path = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      return entry.name === 'node_modules' ? [] : sourceFiles(join(folder, entry.name), path);
    }
    return /(?<!\.d)\.[cm]?[jt]sx?$/.test(entry.name) ? [path] : [];
  });
}
