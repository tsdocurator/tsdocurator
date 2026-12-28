/**
 * @fileoverview
 * @summary The public API of `@tsdocurator/resources`: finds the resources and the examples of a workspace, and renders Markdown (milestone M8).
 * @description
 * ```text
 *   discoverResources   READMEs + resource folders + their links --> resources, assets, diagnostics
 *   discoverExamples    EXAMPLES.md + *.example.md --> the examples, diagnostics
 *   renderMarkdown      Markdown --> HTML, headings, title, unresolved {@link} tags
 *   renderCommentMarkdown   the Markdown of a doc comment --> HTML
 *   highlightCode       code --> HTML with a class for each part, such as a keyword
 *   markdownLinks       Markdown --> the addresses and {@link} tags in it
 *   htmlLinks           HTML --> the addresses and {@link} tags in it
 *   renderHtml          HTML of a landing page --> HTML with the links of the site
 *   splitFrontMatter    file text --> front matter, body
 * ```
 *
 * @example
 * Find and render the resources of a workspace
 * ```ts
 * import { discoverResources, renderMarkdown } from '@tsdocurator/resources';
 *
 * const { resources } = discoverResources('/repo');
 * const pages = resources.map((resource) => renderMarkdown(resource.body, { dropTitle: true }));
 * ```
 * @author MathAid
 */

export {
  commentMarkdownText,
  commentPlaceholder,
  renderCommentMarkdown,
  type ICommentMarkdownOptions,
} from './comment-markdown/index.ts';
export { highlightCode } from './highlight/index.ts';
export {
  discoverResources,
  isSecretFile,
  resolveLocalLink,
  type IDiscoverResourcesOptions,
  type IResourceDiscovery,
  type IResourceProject,
  type IResourceReference,
} from './discover/index.ts';
export {
  discoverExamples,
  parseExamples,
  type IDiscoverExamplesOptions,
  type IExampleDiscovery,
  type IExampleProblem,
  type IParsedExamples,
} from './examples/index.ts';
export { splitFrontMatter, type IFrontMatter } from './front-matter/index.ts';
export {
  htmlLinks,
  markdownLinks,
  renderHtml,
  renderMarkdown,
  type IMarkdownHeading,
  type IMarkdownLink,
  type IMarkdownOptions,
  type IMarkdownReference,
  type IMarkdownScan,
  type IRenderedMarkdown,
} from './markdown/index.ts';
export { slugify } from './resources.utils.ts';
export {
  documentHash,
  documentHeading,
  documentParts,
  hasPart,
  inlineText,
  partText,
  type IMarkdownPartCount,
  type IMarkdownTranslation,
  type IPartOptions,
} from './translate/index.ts';
