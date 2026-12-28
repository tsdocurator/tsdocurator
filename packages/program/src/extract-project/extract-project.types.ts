/**
 * @fileoverview
 * @summary The types of the extraction of a project.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { ITagDefinition } from '@tsdocurator/core/doctree';

/**
 * @summary What to extract: one project and its options.
 * @public
 */
export interface IProjectRequest {
  /** The path of the `tsconfig.json` or `jsconfig.json` of the project. */
  readonly config: string;
  /** A package name or path of the TypeScript to use. Default: the project's own `typescript`. */
  readonly typescript?: string;
  /** The folder that `typescript` resolves from. Default: the project folder. */
  readonly typescriptFrom?: string;
  /** Also read the top-level declarations that no module exports, for an application. Default: `false`. */
  readonly includeNonExported?: boolean;
  /** The last folder to look in for a `tsdoc.json`, usually the workspace root. Default: the project folder. */
  readonly root?: string;
  /** The tag definitions of plugins. They are added to the tags of the `tsdoc.json`. */
  readonly tags?: readonly ITagDefinition[];
}
