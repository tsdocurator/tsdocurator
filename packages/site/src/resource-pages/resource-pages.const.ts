/**
 * @fileoverview
 * @summary The constants of the pages of the resources.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The ids of the layout, which no heading of a document can take.
 * @type {readonly string[]}
 */
export const RESERVED_IDS: readonly string[] = Object.freeze([
  'main',
  'tdc-nav',
  'tdc-rail',
  'tdc-tree',
  'tdc-search-input',
  'resource',
]);

/**
 * @summary The ids of the sections that the overview adds after the README.
 * @type {readonly string[]}
 */
export const OVERVIEW_IDS: readonly string[] = Object.freeze(['packages', 'news']);

/**
 * @summary The icon of each layout.
 * @type {Readonly<Record<string, string>>}
 */
export const TYPE_ICONS: Readonly<Record<string, string>> = Object.freeze({
  /** A plain document. */
  document: 'resource',
  /** An architecture. */
  architecture: 'hierarchy',
  /** A plan. */
  plan: 'milestone',
  /** A roadmap. */
  roadmap: 'milestone',
  /** Milestones. */
  milestones: 'milestone',
  /** Conventions. */
  conventions: 'resource',
  /** A tutorial. */
  tutorial: 'resources',
  /** A changelog. */
  changelog: 'changelog',
  /** A guide. */
  guide: 'resources',
});

/**
 * @summary The words of a status line, and the state they mean, in order of priority.
 * @type {ReadonlyArray<readonly [RegExp, string]>}
 */
export const STATES: ReadonlyArray<readonly [RegExp, string]> = Object.freeze<
  Array<readonly [RegExp, string]>
>([
  [/\b(in progress|partly|partial|started|ongoing)\b/i, 'active'],
  [/\b(done|met|built|complete|completed|accepted|shipped|released)\b/i, 'done'],
  [/\b(blocked|dropped|rejected|cancell?ed|superseded)\b/i, 'blocked'],
  [/\b(planned|draft|todo|to do|not started|proposed|open)\b/i, 'planned'],
]);
