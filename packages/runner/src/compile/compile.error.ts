/**
 * @fileoverview
 * @summary The error of the compiler of examples.
 * @description
 * It does not leave the package: the client gets its message as a diagnostic.
 * @author MathAid
 */

/**
 * @summary An import of an example that the runner does not accept or does not find.
 */
export class ExampleImportError extends Error {
  /** The name of the class: `ExampleImportError`. */
  override readonly name = 'ExampleImportError';
}
