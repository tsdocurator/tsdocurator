/**
 * @fileoverview
 * @summary Reads the types, the parameters, the modifiers and the decorators of a declaration.
 * @description
 * A type keeps the text that the author wrote, with no comments in it. When the author wrote no
 * type, the checker gives the inferred one.
 *
 * ```text
 *   add(value: T, front = false): this
 *       ^ written        ^ inferred: boolean
 * ```
 *
 * The module is internal: `extractProgram` is the public function.
 * @author MathAid
 */

export {
  decoratorsOf,
  headerOf,
  heritageOf,
  inferred,
  isSimpleValue,
  modifiersOf,
  signatureOf,
  signaturesOf,
  typeOf,
  typeParametersOf,
  writtenType,
} from './signatures.ts';
