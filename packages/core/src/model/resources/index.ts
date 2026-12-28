/**
 * @fileoverview
 * @summary The types of the resources of the model: the Markdown documents of a workspace and the local files they link to (milestone M8).
 * @description
 * A resource is a document that is not a doc comment: a README, or a Markdown file of a
 * resource folder such as `docs/`. `@tsdocurator/resources` finds them and the site gives each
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

export { RESOURCE_TYPE } from './resources.const.ts';
export type {
  ILandingFile,
  ILandingText,
  IResource,
  IResourceTranslation,
  TResourceType,
  TTranslationState,
} from './resources.types.ts';
