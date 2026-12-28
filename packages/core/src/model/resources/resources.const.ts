/**
 * @fileoverview
 * @summary The constants of the resources of the model.
 * @description
 * The list is frozen. Its type in the types file comes from it, so there is one list of the values.
 * @author MathAid
 */

/**
 * @summary The layouts of a resource page, by name.
 * @description
 * The type {@linkcode TResourceType} is a value of this list. The `type` of the front matter of a
 * document is one of these values.
 *
 * @example
 * Find the change logs
 * ```ts
 * resources.filter(({ type }) => type === RESOURCE_TYPE.CHANGELOG);
 * ```
 * @public
 */
export const RESOURCE_TYPE = Object.freeze({
  /** The default. */
  DOCUMENT: 'document',
  /** Numbered sections. */
  ARCHITECTURE: 'architecture',
  /** The status of each section. */
  PLAN: 'plan',
  /** The status of each section. */
  ROADMAP: 'roadmap',
  /** The status of each section. */
  MILESTONES: 'milestones',
  /** Numbered sections. */
  CONVENTIONS: 'conventions',
  /** Numbered steps. */
  TUTORIAL: 'tutorial',
  /** One entry for each version. */
  CHANGELOG: 'changelog',
  /** Numbered sections. */
  GUIDE: 'guide',
} as const);
