/**
 * @fileoverview
 * @summary The I/O of the discovery of resources.
 * @description
 * Only this file of the module reads or changes something outside the process.
 * @author MathAid
 */

import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { isAppProject } from '@tsdocurator/workspace';

import { SKIPPED_FOLDERS } from './discover.const.ts';
import { isMarkdown } from './discover.schema.ts';

/**
 * @summary Lists the Markdown files under a folder, with paths relative to the root.
 * @param {string} root The workspace root.
 * @param {string} folder The folder, relative to the root.
 * @returns {string[]} The files, sorted.
 */
export function markdownFiles(root: string, folder: string): string[] {
  const out: string[] = [];
  const walk = (relative: string): void => {
    for (const entry of readdirSync(join(root, relative), { withFileTypes: true })) {
      const path = relative === '' ? entry.name : `${relative}/${entry.name}`;
      if (entry.isDirectory()) {
        if (!SKIPPED_FOLDERS.includes(entry.name) && !isAppProject(join(root, path))) {
          walk(path);
        }
      } else if (entry.isFile() && isMarkdown(entry.name)) {
        out.push(path);
      }
    }
  };
  walk(folder);
  return out.sort();
}
