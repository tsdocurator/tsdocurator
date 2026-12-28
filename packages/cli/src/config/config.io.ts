/**
 * @fileoverview
 * @summary The I/O of the config.
 * @description
 * Only this file of the module runs code of the user: the module of the config.
 * @author MathAid
 */

import { pathToFileURL } from 'node:url';

import type { IConfigModule } from './config.types.ts';

/**
 * @summary Loads a config that is a JavaScript or TypeScript module. The code of the module runs.
 * @param {string} file The absolute path of the module.
 * @returns {Promise<IConfigModule>} The exports of the module.
 * @throws {Error} When the module does not load.
 */
export async function importModule(file: string): Promise<IConfigModule> {
  return (await import(pathToFileURL(file).href)) as IConfigModule;
}
