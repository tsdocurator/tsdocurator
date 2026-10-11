/**
 * @fileoverview
 * @summary Makes the JSON Schema of the documentation model from its TypeScript types, or checks that it is up to date.
 * @description
 * The schema is made from the type `IDocModel` of `packages/core/src/model/index.ts`, so
 * the schema and the types cannot drift apart (P-001). The script writes
 * `packages/core/schema/model.schema.json`. With `--check`, it writes nothing and exits
 * with code 1 when the file is not what the types give. `pnpm check` runs the check.
 *
 * ```text
 *   model types --ts-json-schema-generator--> schema --compare--> model.schema.json
 * ```
 *
 * @example
 * Update the schema after a change to the model types
 * ```bash
 * node scripts/build-schemas.ts
 * ```
 * @example
 * Check that the schema is up to date
 * ```bash
 * node scripts/build-schemas.ts --check
 * ```
 * @author MathAid
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createGenerator } from 'ts-json-schema-generator';

/**
 * @summary The root folder of the repository.
 * @type {string}
 */
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * @summary The path of the schema file.
 * @type {string}
 */
const OUTPUT = join(ROOT, 'packages', 'core', 'schema', 'model.schema.json');

/**
 * @summary The schema, made from the model types.
 * @type {object}
 */
const schema = createGenerator({
  path: join(ROOT, 'packages', 'core', 'src', 'model', 'index.ts'),
  tsconfig: join(ROOT, 'tsconfig.json'),
  type: 'IDocModel',
  expose: 'export',
  topRef: true,
  jsDoc: 'basic',
  additionalProperties: false,
  skipTypeCheck: true,
}).createSchema('IDocModel');

/**
 * @summary The schema with an id and a title, as JSON text with a line break at the end.
 * @type {string}
 */
const text = `${JSON.stringify(
  {
    $id: 'https://altjsdoc.invalid/schema/model.schema.json',
    title: 'altjsdoc documentation model (placeholder name)',
    ...schema,
  },
  null,
  2,
)}\n`;

if (process.argv.includes('--check')) {
  const current = existsSync(OUTPUT) ? readFileSync(OUTPUT, 'utf8').replace(/\r\n/g, '\n') : '';
  if (current !== text) {
    console.error(
      'packages/core/schema/model.schema.json is not up to date. Run: node scripts/build-schemas.ts',
    );
    process.exitCode = 1;
  } else {
    console.log('The model schema is up to date.');
  }
} else {
  mkdirSync(dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, text);
  console.log(`Wrote ${OUTPUT}.`);
}
