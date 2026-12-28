/**
 * @fileoverview
 * @summary The helpers of the commands.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import type { IModelDiagnostic } from '@tsdocurator/core/model';

/**
 * @summary Writes one diagnostic in the form `file:line:column severity code message`.
 * @param {IModelDiagnostic} diagnostic The diagnostic.
 * @returns {string} One line.
 */
export function formatDiagnostic(diagnostic: IModelDiagnostic): string {
  const place =
    diagnostic.file === undefined
      ? (diagnostic.project ?? 'workspace')
      : `${diagnostic.file}${diagnostic.line === undefined ? '' : `:${diagnostic.line}:${diagnostic.column ?? 1}`}`;
  return `${place} ${diagnostic.severity} ${diagnostic.code} ${diagnostic.message}`;
}
