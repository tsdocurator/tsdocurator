/**
 * @fileoverview
 * @summary The helpers of the visible part of a model.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import type { IProjectModel } from '@tsdocurator/core/model';

/**
 * @summary Tells if a project has entry points, so its users can import only a part of it.
 * @param {IProjectModel | undefined} project The project.
 * @returns {boolean} `true` for a library.
 */
export function hasEntries(project: IProjectModel | undefined): boolean {
  return (project?.tree?.imports ?? []).length > 0;
}
