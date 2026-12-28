/**
 * @fileoverview
 * @summary The constants of the check of a message.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The definition of the parameters of each method that has parameters.
 * @type {Readonly<Record<string, string>>}
 * @public
 */
export const PARAMS_DEFINITION: Readonly<Record<string, string>> = Object.freeze({
  initialize: 'IInitializeParams',
  'environment/prepare': 'IPrepareParams',
  'run/start': 'IRunStartParams',
  'run/stdin': 'IRunStdinParams',
  'run/stop': 'IRunStopParams',
  'run/output': 'IRunOutputParams',
  'run/exit': 'IRunExitParams',
  '$/cancelRequest': 'ICancelParams',
});

/**
 * @summary The definition of the result of each request that has one.
 * @type {Readonly<Record<string, string>>}
 * @public
 */
export const RESULT_DEFINITION: Readonly<Record<string, string>> = Object.freeze({
  initialize: 'IInitializeResult',
  'environment/prepare': 'IPrepareResult',
  'run/start': 'IRunStartResult',
});
