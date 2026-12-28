/**
 * @fileoverview
 * @summary The I/O of the syntax colors.
 * @description
 * Only this file of the module reads or changes something outside the process.
 * @author MathAid
 */

import { createRequire } from 'node:module';
import type { LanguageRegistration } from '@shikijs/core';

/**
 * @summary Loads a grammar at its first use. A site needs only a few of the grammars, and each one takes time.
 * @type {NodeJS.Require}
 */
export const require = createRequire(import.meta.url);

/**
 * @summary Reads a grammar.
 * @param {string} language The name of one module of `@shikijs/langs`. The caller checks that it is not a path.
 * @returns {LanguageRegistration[]} The grammar, and the grammars that it needs.
 * @throws {Error} When there is no such module: the error of Node.js.
 */
export function readGrammar(language: string): LanguageRegistration[] {
  const { default: grammar } = require(`@shikijs/langs/${language}`) as {
    /** The grammar, after the grammars that it uses. */
    readonly default: LanguageRegistration[];
  };
  return grammar;
}
