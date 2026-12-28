/**
 * @fileoverview
 * @summary The constants of the left panel.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

/**
 * @summary The order of names in the sidebar: alphabetical, with no difference of case.
 * @description
 * Each page sorts its sidebar. One shared collator is many times faster than
 * `localeCompare` with options, which makes a collator for each call.
 * @type {Intl.Collator}
 */
export const NAME_ORDER: Intl.Collator = new Intl.Collator('en', { sensitivity: 'base' });
