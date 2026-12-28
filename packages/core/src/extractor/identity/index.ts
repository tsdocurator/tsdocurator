/**
 * @fileoverview
 * @summary Gives each declaration its id, its name and its place.
 * @description
 * The id of a symbol comes from the file and the names above it, so it is the same in each build.
 *
 * ```text
 *   declaration --> src/queue.ts:Queue.add   idOf: a symbol of the project
 *               --> @webkrnl/core/state      externalOf: a symbol of another package
 * ```
 *
 * The module is internal: `extractProgram` is the public function.
 * @author MathAid
 */

export {
  externalOf,
  idOf,
  inProject,
  isStatic,
  literalMembers,
  locationOf,
  nameOf,
  relative,
  resolveAlias,
  targetOf,
  valueOf,
} from './identity.ts';
