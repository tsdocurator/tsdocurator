/**
 * @fileoverview
 * @summary Finds the relations between symbols for the Javadoc pages: the class and interface hierarchy, and where each type is used.
 * @description
 * {@linkcode findRelations} reads the type references of the linked model one time:
 *
 * ```text
 *   heritage.extends     class --> its base class         interface --> its base interfaces
 *   heritage.implements  class --> its interfaces
 *   every type text      parameter, return, member type, type-alias body, heritage
 *                        --> a "use" of each symbol that the text names
 * ```
 *
 * The hierarchy and the uses only hold symbols that have a page, so every entry can be a
 * link. A reference to a symbol outside the workspace, such as `Error`, stays as text: it
 * shows as the root of a hierarchy tree.
 *
 * @example
 * The direct subclasses of a class
 * ```ts
 * const relations = findRelations(model, plan);
 * relations.subclasses.get('@fx/lib:Shape');
 * ```
 * @author MathAid
 */

export { findRelations } from './relations.ts';
export type { IHeritageLink, IRelations, IUse, TUseKind } from './relations.types.ts';
