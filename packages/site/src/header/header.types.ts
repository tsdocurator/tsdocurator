/**
 * @fileoverview
 * @summary The types of the header.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary What a choice of the Appearance panel can have beside its text.
 */
export interface IChoiceExtras {
  /** The color of an accent. The choice is then a circle in this color. */
  readonly swatch?: string;
  /** What the choice does. It is the tooltip of the choice, and screen readers say it too. */
  readonly hint?: string;
}
