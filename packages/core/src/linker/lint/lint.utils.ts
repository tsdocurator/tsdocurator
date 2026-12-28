/**
 * @fileoverview
 * @summary The helpers of the checks of the model.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { DIAGNOSTIC_SOURCE } from '../../model/linked/linked.const.ts';
import type { IDocSymbol, IModelDiagnostic } from '../../model/linked/linked.types.ts';

/**
 * @summary Tells if a symbol is public: its page is an entry point.
 * @param {IDocSymbol} symbol The symbol.
 * @returns {boolean} `true` for a symbol on an entry point page.
 */
export function isPublic(symbol: IDocSymbol): boolean {
  return symbol.page.reason === 'entry' || symbol.page.reason === 'namespace';
}

/**
 * @summary Makes a lint diagnostic at the place of a symbol.
 * @param {IDocSymbol} symbol The symbol.
 * @param {string} code The code.
 * @param {IModelDiagnostic['severity']} severity The severity.
 * @param {string} message The text for the user.
 * @returns {IModelDiagnostic} The diagnostic.
 */
export function at(
  symbol: IDocSymbol,
  code: string,
  severity: IModelDiagnostic['severity'],
  message: string,
): IModelDiagnostic {
  return {
    source: DIAGNOSTIC_SOURCE.LINT,
    code,
    severity,
    message,
    project: symbol.project,
    file: symbol.source.file,
    line: symbol.source.line,
    column: symbol.source.column,
  };
}
