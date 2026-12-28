/**
 * @fileoverview
 * @summary The helpers of the compiler of examples.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { stripVTControlCharacters } from 'node:util';

import type { IDiagnostic } from '@tsdocurator/runner-protocol';

import { EXAMPLE_SCHEME, PREFIX } from './compile.const.ts';
import type { IBundleLog } from './compile.types.ts';

/**
 * @summary Returns the problems of a failed bundle, with the names of the files of the run.
 * @param {unknown} error The error of the bundler.
 * @returns {IDiagnostic[]} The problems.
 */
export function diagnosticsOf(error: unknown): IDiagnostic[] {
  const list = (error as { /** The problems. */ readonly errors?: readonly IBundleLog[] }).errors;
  return (list ?? [error as IBundleLog]).map((log) => {
    // The first line is the problem. A picture of the source follows, which the page has already.
    const text = stripVTControlCharacters(log.message ?? String(error)).replaceAll(PREFIX, '');
    const message = (text.split('\n')[0] ?? text).replace(/^\[[A-Z_]+\] /, '').trim();
    const id = log.loc?.file ?? log.id;
    return {
      message,
      ...(id?.startsWith(PREFIX) === true ? { file: id.slice(PREFIX.length) } : {}),
      ...(log.loc === undefined ? {} : { line: log.loc.line, column: log.loc.column + 1 }),
    };
  });
}

/**
 * @summary Returns the name of a source file for stack traces, with no path of the server.
 * @param {string} path The path in the source map.
 * @returns {string} The name of a file of the run, or `package:/` and the last three parts of the path.
 */
export function mapPath(path: string): string {
  const parts = path.split(/[\\/]/);
  const at = parts.indexOf(PREFIX.slice(0, -1));
  return at === -1
    ? `package:/${parts.slice(-3).join('/')}`
    : EXAMPLE_SCHEME + parts.slice(at + 1).join('/');
}
