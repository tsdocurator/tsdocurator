/**
 * @fileoverview
 * @summary Reads the doc comments of a declaration and of a file.
 * @description
 * ```text
 *   declaration --> the last doc comment before it --> parseDocComment --> IDocComment
 *                                                            |
 *                                                            +--> problems, and what the checker
 *                                                                 found for each {@link} tag
 * ```
 *
 * The first comment of a file is its overview when it has `@fileoverview`, or a tag with the same
 * meaning. The module parses each comment one time, and keeps each problem one time.
 *
 * The module is internal: `extractProgram` is the public function.
 * @author MathAid
 */

export {
  docOf,
  linksOf,
  namedTagDoc,
  overloadedDocOf,
  overviewOf,
  parameterDocOf,
  parseComment,
} from './comments.ts';
