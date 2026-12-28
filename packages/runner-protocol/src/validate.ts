/**
 * @fileoverview
 * @summary Checks a message of the runner protocol against the JSON Schema.
 * @description
 * JSON-RPC responses do not name their method, so a check needs the definition by name.
 * {@linkcode PARAMS_DEFINITION} and {@linkcode RESULT_DEFINITION} give it for each method.
 *
 * ```text
 *   { method: 'run/start', params }  --> PARAMS_DEFINITION['run/start'] --> 'IRunStartParams'
 *   { id: 3, result }                --> the request 3 was 'run/start'  --> 'IRunStartResult'
 * ```
 *
 * @example
 * Check the parameters of a request
 * ```ts
 * const problems = schemaProblems('IRunStartParams', message.params);
 * if (problems.length > 0) replyWithError(ERROR_CODE.INVALID_PARAMS, problems.join(' '));
 * ```
 * @author MathAid
 */

import { readFileSync } from 'node:fs';

import { Ajv, type ValidateFunction } from 'ajv';

/**
 * @summary The definition of the parameters of each method that has parameters.
 * @type {Readonly<Record<string, string>>}
 * @public
 */
export const PARAMS_DEFINITION: Readonly<Record<string, string>> = {
  initialize: 'IInitializeParams',
  'environment/prepare': 'IPrepareParams',
  'run/start': 'IRunStartParams',
  'run/stdin': 'IRunStdinParams',
  'run/stop': 'IRunStopParams',
  'run/output': 'IRunOutputParams',
  'run/exit': 'IRunExitParams',
  '$/cancelRequest': 'ICancelParams',
};

/**
 * @summary The definition of the result of each request that has one.
 * @type {Readonly<Record<string, string>>}
 * @public
 */
export const RESULT_DEFINITION: Readonly<Record<string, string>> = {
  initialize: 'IInitializeResult',
  'environment/prepare': 'IPrepareResult',
  'run/start': 'IRunStartResult',
};

/**
 * @summary The validators that were compiled, by definition.
 * @type {Map<string, ValidateFunction>}
 */
const validators = new Map<string, ValidateFunction>();

/**
 * @summary The validator with the schema. It is made on first use.
 * @type {Ajv | undefined}
 */
let ajv: Ajv | undefined;

/**
 * @summary Returns the validator of a definition of the schema.
 * @param {string} definition The name of the definition.
 * @returns {ValidateFunction} The validator.
 * @throws {Error} When the schema does not have the definition.
 */
function validatorOf(definition: string): ValidateFunction {
  const known = validators.get(definition);
  if (known !== undefined) {
    return known;
  }
  if (ajv === undefined) {
    const file = new URL('../schema/messages.schema.json', import.meta.url);
    ajv = new Ajv({ allErrors: true, strict: false });
    ajv.addSchema(JSON.parse(readFileSync(file, 'utf8')) as object, 'messages');
  }
  const validator = ajv.getSchema(`messages#/definitions/${definition}`);
  if (validator === undefined) {
    throw new Error(`The schema of the runner protocol has no definition "${definition}".`);
  }
  validators.set(definition, validator);
  return validator;
}

/**
 * @summary Returns the problems of a value against one definition of the schema.
 *
 * @example
 * Example 1: A valid value
 * ```ts
 * schemaProblems('IRunStopParams', { runId: 'a1' }); // []
 * ```
 *
 * @example
 * Example 2: A field is missing
 * ```ts
 * schemaProblems('IRunStopParams', {}); // ["must have required property 'runId'."]
 * ```
 *
 * @param {string} definition The name of the definition, such as `IRunStartParams` or `TServerMessage`.
 * @param {unknown} value The value.
 * @returns {string[]} One sentence for each problem. Empty when the value is valid.
 *
 * @throws {Error} When the schema does not have the definition.
 *
 * @public
 */
export function schemaProblems(definition: string, value: unknown): string[] {
  const validator = validatorOf(definition);
  if (validator(value)) {
    return [];
  }
  return (validator.errors ?? []).map((error) =>
    `${error.instancePath} ${error.message ?? 'is not valid'}.`.trim(),
  );
}
