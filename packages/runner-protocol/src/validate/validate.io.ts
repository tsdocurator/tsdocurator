/**
 * @fileoverview
 * @summary The I/O of the check of a message: it reads the JSON Schema of the package.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { readFileSync } from 'node:fs';

/**
 * @summary Reads the JSON Schema of the messages.
 * @returns {object} The schema, with one definition for each type.
 */
export function readMessageSchema(): object {
  const file = new URL('../../schema/messages.schema.json', import.meta.url);
  return JSON.parse(readFileSync(file, 'utf8')) as object;
}
