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

export { PARAMS_DEFINITION, RESULT_DEFINITION } from './validate.const.ts';
export { schemaProblems } from './validate.ts';
