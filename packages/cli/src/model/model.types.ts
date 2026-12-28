/**
 * @fileoverview
 * @summary The types of the model.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { TProjectRole } from '@tsdocurator/core/model';
import type { IPlugin } from '@tsdocurator/core/plugin';

/**
 * @summary The options of {@linkcode createModel}.
 * @public
 */
export interface ICreateModelOptions {
  /** The number of worker threads for the extraction. `0` runs in the current thread. */
  readonly workers?: number;
  /** A package name or path of the TypeScript to use for every project. */
  readonly typescript?: string;
  /** The folder that `typescript` resolves from. Default: the workspace root. */
  readonly typescriptFrom?: string;
  /** Glob of project folders to role, as in `discoverWorkspace`. */
  readonly roles?: Readonly<Record<string, TProjectRole>>;
  /** Project folder to tsconfig or jsconfig, both relative to the root, for projects whose config is not found. */
  readonly configs?: Readonly<Record<string, string>>;
  /** Plugins with workspace hooks or tag hooks. */
  readonly plugins?: readonly IPlugin[];
  /** The resources to find, or `false` for none. Default: the READMEs and `docs/`. */
  readonly resources?: false | ICreateModelResources;
  /** The example files to leave out, or `false` to read none. Default: every `EXAMPLES.md` and `*.example.md` of the projects. */
  readonly examples?: false | ICreateModelExamples;
}

/**
 * @summary The example options of {@linkcode createModel}.
 * @public
 */
export interface ICreateModelExamples {
  /** Globs of example files to leave out. */
  readonly exclude?: readonly string[];
}

/**
 * @summary The resource options of {@linkcode createModel}.
 * @public
 */
export interface ICreateModelResources {
  /** The folders of Markdown documents, relative to the workspace root. Default: `["docs"]`. */
  readonly folders?: readonly string[];
  /** Adds the README of the root and of each project. Default: `true`. */
  readonly readme?: boolean;
  /** Globs of Markdown files to leave out. */
  readonly exclude?: readonly string[];
  /** The target locales, to find whole-file translations. */
  readonly locales?: readonly string[];
  /** The landing page, relative to the workspace root. */
  readonly landing?: string;
}
