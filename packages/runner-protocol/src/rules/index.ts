/**
 * @fileoverview
 * @summary The rules that a runner server must keep, one function for each.
 * @description
 * A rule gets a context, opens one or more clients and returns nothing when the server keeps it.
 *
 * | The rule                     | The result                                       |
 * | ---------------------------- | ------------------------------------------------ |
 * | returns                      | `pass`, when each message agrees with the schema |
 * | throws {@linkcode SkipRule}  | `skip`: the server does not have this part       |
 * | throws another error         | `fail`, with the message of the error            |
 *
 * The module is internal: `runConformance` is the public function.
 * @author MathAid
 */

export { RULES } from './rules.ts';
export { SkipRule } from './rules.error.ts';
export type { IRuleContext } from './rules.types.ts';
export { initializeParams } from './rules.utils.ts';
