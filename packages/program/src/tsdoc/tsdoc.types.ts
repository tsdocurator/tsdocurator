/**
 * @fileoverview
 * @summary The types of the tags of a project.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { ITagDefinition, TagRegistry } from '@tsdocurator/core/doctree';
import type { ITagFileProblem } from '@tsdocurator/core/model';

/**
 * @summary Where to look for the tags of a project.
 * @public
 */
export interface IProjectTagsOptions {
  /** The last folder to look in, usually the workspace root. Default: the project folder. */
  readonly root?: string;
  /** More tag definitions, from the plugins. They come after the tags of the file. */
  readonly definitions?: readonly ITagDefinition[];
}

/**
 * @summary The tags of a project.
 * @public
 */
export interface IProjectTags {
  /** The standard tags, the tags of the `tsdoc.json` file and the tags of the plugins. */
  readonly registry: TagRegistry;
  /** The path of the `tsdoc.json` file, when there is one. */
  readonly file?: string;
  /** The problems in the file, with paths relative to the project folder. */
  readonly problems: readonly ITagFileProblem[];
}
