/**
 * @fileoverview
 * @summary The errors of the rules.
 * @description
 * They do not leave the conformance runner: it makes a result from each one.
 * @author MathAid
 */

/**
 * @summary A rule that does not apply to the server.
 */
export class SkipRule extends Error {
  /** The name of the class: `SkipRule`. */
  override readonly name = 'SkipRule';
}
