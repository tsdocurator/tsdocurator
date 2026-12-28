/**
 * @fileoverview
 * @summary The types of the discovery of resources.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { ILandingFile, IModelDiagnostic, IResource } from '@tsdocurator/core/model';

/**
 * @summary A project, as far as discovery needs it.
 * @public
 */
export interface IResourceProject {
  /** The name of the project. */
  readonly name: string;
  /** The folder of the project, relative to the workspace root. Empty for the root. */
  readonly dir: string;
}

/**
 * @summary The options of {@linkcode discoverResources}.
 * @public
 */
export interface IDiscoverResourcesOptions {
  /** The resource folders, relative to the workspace root. Default: `["docs"]`. A missing folder is a diagnostic only when it is configured. */
  readonly folders?: readonly string[];
  /** Adds the README of the root and of each project. Default: `true`. */
  readonly readme?: boolean;
  /** Globs of files to leave out, relative to the workspace root, such as `docs/drafts/**`. */
  readonly exclude?: readonly string[];
  /** The projects, for their READMEs and to know which project a file belongs to. */
  readonly projects?: readonly IResourceProject[];
  /** The target locales, to find the translations of whole files. */
  readonly locales?: readonly string[];
  /** The example files, relative to the workspace root. They are not resources, but their links are read too. */
  readonly examples?: readonly string[];
  /** The landing page, relative to the workspace root: a Markdown or an HTML file. It is not a resource, but its links are read too. */
  readonly landing?: string;
}

/**
 * @summary A `{@link}` tag of a resource or of an example file.
 * @public
 */
export interface IResourceReference {
  /** The reference, such as `Queue#peek`. */
  readonly target: string;
  /** The file that has the tag, relative to the workspace root. */
  readonly file: string;
  /** The line of the file, from 1. */
  readonly line: number;
  /** The project whose folder has the file. */
  readonly project?: string;
}

/**
 * @summary What {@linkcode discoverResources} found.
 * @public
 */
export interface IResourceDiscovery {
  /** The resources, in path order. */
  readonly resources: readonly IResource[];
  /** The local files that the resources embed or link to, in path order. */
  readonly assets: readonly string[];
  /** The landing page, when the options name a file that exists. */
  readonly landing?: ILandingFile;
  /** The `{@link}` tags of the resources and of the example files, to resolve against the model. */
  readonly references: readonly IResourceReference[];
  /** The problems: broken links, links out of the workspace, secret files, bad front matter. */
  readonly diagnostics: readonly IModelDiagnostic[];
}
