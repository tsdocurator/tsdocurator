/**
 * @fileoverview
 * @summary The types of the resources of the model: the Markdown documents of a workspace and the local files they link to (milestone M8).
 * @description
 * A resource is a document that is not a doc comment: a README, or a Markdown file of a
 * resource folder such as `docs/`. `@altjsdoc/resources` finds them and the site gives each
 * one a page. The model keeps the source text, not HTML, so a generator can render it in
 * its own way.
 *
 * ```text
 *   IDocModel
 *   +-- resources: IResource[]   path, title, type, meta, body, translations
 *   +-- assets: string[]         images and other local files that the resources link to
 * ```
 *
 * Every path is relative to the workspace root, with `/` separators (R-06).
 *
 * @example
 * The titles of the resources of a folder
 * ```ts
 * (model.resources ?? []).filter((resource) => resource.path.startsWith('docs/')).map((resource) => resource.title);
 * ```
 * @author MathAid
 */

import type { JsonValue } from './types.ts';

/**
 * @summary The layout of a resource page, from the `type` of its front matter or from its file name.
 * @description
 * `document` is the default. The others add to it: `architecture`, `conventions` and
 * `guide` number their sections; `plan`, `roadmap` and `milestones` show the status of
 * each section; `tutorial` shows numbered steps; `changelog` shows one entry for each
 * version.
 * @public
 */
export type ResourceType =
  | 'document'
  | 'architecture'
  | 'plan'
  | 'roadmap'
  | 'milestones'
  | 'conventions'
  | 'tutorial'
  | 'changelog'
  | 'guide';

/**
 * @summary One resource: a Markdown document of the workspace.
 * @public
 */
export interface IResource {
  /** The file, relative to the workspace root, for example `docs/ARCHITECTURE.md`. */
  readonly path: string;
  /** Why the resource is in the site: a resource folder, a README, or a link from another resource. */
  readonly origin: 'folder' | 'readme' | 'link';
  /** The project whose folder has the file, for a package README. */
  readonly project?: string;
  /** The title: `title` in the front matter, else the first `#` heading, else the file name. */
  readonly title: string;
  /** The layout of the page. */
  readonly type: ResourceType;
  /** The front matter, or an empty object. */
  readonly meta: Readonly<Record<string, JsonValue>>;
  /** The Markdown text after the front matter. */
  readonly body: string;
  /** The line of the file where the body starts, from 1. */
  readonly bodyLine: number;
  /** The translations of the whole file, by locale: the file, relative to the workspace root. */
  readonly translations: Readonly<Record<string, string>>;
}
