/**
 * @fileoverview
 * @summary The helpers of the pool of workers.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { PROJECT_STATUS, type IProjectExtraction } from '@tsdocurator/core/model';

import type { IProjectRequest } from '../extract-project/extract-project.types.ts';

/**
 * @summary Makes a failed extraction for a request whose worker threw or stopped.
 * @param {IProjectRequest} request The request.
 * @param {string} message What went wrong.
 * @returns {IProjectExtraction} A failed extraction with one problem.
 */
export function crashed(request: IProjectRequest, message: string): IProjectExtraction {
  return {
    project: request.config,
    typescriptVersion: 'unknown',
    status: PROJECT_STATUS.FAILED,
    diagnostics: [
      { code: 0, message: `tsdocurator failed while it read this project: ${message}` },
    ],
    modules: [],
    symbols: {},
    docProblems: [],
    layout: {},
  };
}
