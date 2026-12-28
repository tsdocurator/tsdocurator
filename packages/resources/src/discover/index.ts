/**
 * @fileoverview
 * @summary Finds the resources of a workspace: the READMEs, the Markdown files of the resource folders, the Markdown files they link to, and the local files they embed.
 * @description
 * Discovery starts from three sources and follows the local links of each document:
 *
 * ```text
 *   README.md of the root and of each project  --+
 *   *.md under the resource folders (docs/)    --+--> resources --> links --> *.md: more resources
 *                                                                        +--> other files: assets
 * ```
 *
 * - A file of a target locale, `NAME.<locale>.md` or `<locale>/NAME.md` beside `NAME.md`,
 *   is the translation of `NAME.md`, not a resource of its own (M8.3).
 * - An asset must be in the workspace and must not be a secret: `.env` files, keys and
 *   certificates are never copied (R-06). Such a link is a diagnostic.
 * - A local link to a file that does not exist is a diagnostic too.
 *
 * Every path in the result is relative to the workspace root, with `/` separators.
 *
 * @example
 * The resources of a workspace
 * ```ts
 * const { resources, assets, diagnostics } = discoverResources('/repo', { projects });
 * ```
 * @author MathAid
 */

export { discoverResources } from './discover.ts';
export { isSecretFile } from './discover.schema.ts';
export { resolveLocalLink } from './discover.utils.ts';
export type {
  IDiscoverResourcesOptions,
  IResourceDiscovery,
  IResourceProject,
  IResourceReference,
} from './discover.types.ts';
