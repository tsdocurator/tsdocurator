/**
 * @fileoverview
 * @summary The types of the data scripts.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary One node of the sidebar data of a project.
 */
export interface INavNode {
  /** The text of the node. */
  readonly label: string;
  /** The path of the page of the node, relative to the locale folder, so every locale shares the data. */
  readonly path?: string;
  /** The child nodes. */
  readonly children?: readonly INavNode[];
}
