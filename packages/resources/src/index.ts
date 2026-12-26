/**
 * @fileoverview
 * @summary The public API of `@altjsdoc/resources`: finds the resources of a workspace and renders their Markdown (milestone M8).
 * @description
 * ```text
 *   discoverResources   READMEs + resource folders + their links --> resources, assets, diagnostics
 *   renderMarkdown      Markdown --> HTML, headings, title, unresolved {@link} tags
 *   markdownLinks       Markdown --> the addresses and {@link} tags in it
 *   splitFrontMatter    file text --> front matter, body
 * ```
 *
 * @example
 * Find and render the resources of a workspace
 * ```ts
 * import { discoverResources, renderMarkdown } from '@altjsdoc/resources';
 *
 * const { resources } = discoverResources('/repo');
 * const pages = resources.map((resource) => renderMarkdown(resource.body, { dropTitle: true }));
 * ```
 * @author MathAid
 */

export {
  discoverResources,
  isSecretFile,
  resolveLocalLink,
  type IDiscoverResourcesOptions,
  type IResourceDiscovery,
  type IResourceProject,
} from './discover.ts';
export { splitFrontMatter, type IFrontMatter } from './front-matter.ts';
export {
  markdownLinks,
  renderMarkdown,
  slugify,
  type IMarkdownHeading,
  type IMarkdownLink,
  type IMarkdownOptions,
  type IMarkdownReference,
  type IMarkdownScan,
  type IRenderedMarkdown,
} from './markdown.ts';
