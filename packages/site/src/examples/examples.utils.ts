/**
 * @fileoverview
 * @summary The helpers of the examples of a page.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import type { IExampleFile } from '@tsdocurator/core/model';

import type { ISiteContext } from '../site.types.ts';

/**
 * @summary Returns the place of an example file in its project, to tell files with the same title apart.
 * @param {ISiteContext} site The site.
 * @param {IExampleFile} file The file.
 * @returns {string} The folder of an `EXAMPLES.md`, such as `src/device`, or the path of a `*.example.md`.
 */
export function placeOf(site: ISiteContext, file: IExampleFile): string {
  const dir =
    site.model.projects.find((project) => project.info.name === file.project)?.info.dir ?? '';
  const path = dir === '' ? file.path : file.path.slice(dir.length + 1);
  return path.replace(/(?:^|\/)EXAMPLES\.\w+$/i, '') || '.';
}
