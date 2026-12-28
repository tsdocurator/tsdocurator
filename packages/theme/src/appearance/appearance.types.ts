/**
 * @fileoverview
 * @summary The types of the reader options.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary One accent of the runtime set.
 * @public
 */
export interface IAccent {
  /** The name to show in the Appearance panel, for example `Periwinkle`. */
  readonly label: string;
  /** The accent in the light theme. It needs 4.5:1 contrast on the light panels. */
  readonly light: string;
  /** The accent in the dark theme, and the underline color in both themes. */
  readonly dark: string;
}
