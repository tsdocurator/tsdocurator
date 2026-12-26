/**
 * @fileoverview
 * @summary Writes the "Examples" section of a module page, from the example files of its folder (milestone M8).
 * @description
 * The plan gives each example file to a module page (`plan.examples`). The section shows the
 * files in path order, and each example as an accordion:
 *
 * ```text
 *   Examples                                     <details id="examples">
 *   +-- the state module                         one example file: title and intro
 *       +-- Render a view in any framework  [any]    <details id="example-core-views">
 *           description
 *           main.ts      the source files
 *           Output       what the example prints
 * ```
 *
 * The examples are source code with no Run button: altjsdoc does not run them (P-032). The
 * accordions start closed on a page with many examples, and a link to an example opens it.
 *
 * @example
 * Add the section to a page
 * ```ts
 * const examples = examplesSection(site, '@webkrnl/core', page.path);
 * if (examples !== undefined) parts.push(examples.html);
 * ```
 * @author MathAid
 */

import { resolveReference } from '@altjsdoc/core/linker';
import type { IExample, IExampleFile, ModuleId } from '@altjsdoc/core/model';
import { commentMarkdownText, renderCommentMarkdown, renderMarkdown } from '@altjsdoc/resources';

import { escapeHtml } from './html.ts';
import { hrefOf, icon, localHrefOf, type ISiteContext, type ITocEntry } from './pages.ts';
import { exampleAnchor, exampleFileAnchor } from './plan.ts';
import { textDirection } from './webkrnl-i18n.ts';

/**
 * @summary The most examples of a page that start open.
 * @type {number}
 */
const OPEN_EXAMPLES = 4;

/**
 * @summary The "Examples" section of a page: its HTML, and its entry of "On this page".
 * @internal
 */
export interface IExamplesSection {
  /** The HTML of the examples, with no heading. */
  readonly html: string;
  /** The entry of the contents, with the files or the examples under it. */
  readonly toc: ITocEntry;
}

/**
 * @summary Writes a one-line Markdown text, such as a title, with no paragraph around it.
 * @param {string} text The Markdown.
 * @returns {string} The HTML.
 */
function lineHtml(text: string): string {
  return renderCommentMarkdown(text, { parts: [] }).replace(/^<p>|<\/p>$/g, '');
}

/**
 * @summary Returns the title of an example file, without the word "Examples" at its start: the section has that title.
 * @param {IExampleFile} file The file.
 * @returns {string} The title, in Markdown.
 */
function fileTitle(file: IExampleFile): string {
  return file.title.replace(/^examples?\s*(?::|of|for)?\s+/i, '');
}

/**
 * @summary Returns the place of an example file in its project, to tell files with the same title apart.
 * @param {ISiteContext} site The site.
 * @param {IExampleFile} file The file.
 * @returns {string} The folder of an `EXAMPLES.md`, such as `src/device`, or the path of a `*.example.md`.
 */
function placeOf(site: ISiteContext, file: IExampleFile): string {
  const dir =
    site.model.projects.find((project) => project.info.name === file.project)?.info.dir ?? '';
  const path = dir === '' ? file.path : file.path.slice(dir.length + 1);
  return path.replace(/(?:^|\/)EXAMPLES\.\w+$/i, '') || '.';
}

/**
 * @summary Writes the "Examples" section of a module page.
 *
 * @description
 * In a target locale, the text of the examples is in the source language until M8.3, so each
 * file has the language, the direction and the "not translated" note of a fallback, and the
 * labels of altjsdoc in it have the language of the page.
 *
 * @example
 * Example 1: A page with examples
 * ```ts
 * examplesSection(site, '@webkrnl/core', page.path)?.toc.children?.length;
 * ```
 *
 * @example
 * Example 2: A page with none
 * ```ts
 * examplesSection(site, '@fx/empty', page.path); // undefined
 * ```
 *
 * @param {ISiteContext} site The site.
 * @param {ModuleId} id The module of the page.
 * @param {string} path The output path of the page.
 * @returns {IExamplesSection | undefined} The section, or `undefined` when the page has no examples.
 *
 * @internal
 */
export function examplesSection(
  site: ISiteContext,
  id: ModuleId,
  path: string,
): IExamplesSection | undefined {
  const files = (site.plan.examples.get(id) ?? []).filter((file) => file.examples.length > 0);
  if (files.length === 0) {
    return undefined;
  }
  const { i18n } = site;
  const fallback = site.locale !== i18n.source;
  // The labels of altjsdoc, inside a part that is in the source language.
  const own = fallback
    ? ` lang="${escapeHtml(site.locale)}" dir="${textDirection(site.locale)}"`
    : '';
  const foreign = fallback
    ? ` lang="${escapeHtml(i18n.source)}" dir="${textDirection(i18n.source)}" data-untranslated="${escapeHtml(i18n.text('doc.untranslated'))}"`
    : '';
  const text = (file: IExampleFile, markdown: string, idPrefix: string): string =>
    markdown === ''
      ? ''
      : `<div class="ajd-document ajd-example-text">${
          renderMarkdown(markdown, {
            href: (href) => localHrefOf(site, path, file.path, href),
            reference: (target) => {
              const found = resolveReference(site.model, target, file.project).target;
              return found === undefined ? undefined : hrefOf(site, path, found);
            },
            idPrefix,
          }).html
        }</div>`;
  const block = (label: string, className: string, language: string, code: string): string =>
    `<figure class="ajd-example-block${className}"><figcaption${own}>${label}</figcaption><pre class="ajd-code" tabindex="0"${language === '' ? '' : ` data-language="${escapeHtml(language)}"`}><code>${escapeHtml(code)}</code></pre></figure>`;
  const count = files.reduce((sum, file) => sum + file.examples.length, 0);
  const open = count <= OPEN_EXAMPLES ? ' open' : '';
  const exampleHtml = (file: IExampleFile, example: IExample): string => {
    const anchor = exampleAnchor(example.id);
    const sources = example.files.map((source) =>
      block(`<code>${escapeHtml(source.name)}</code>`, '', source.language, source.code),
    );
    const output =
      example.output === undefined || example.output === ''
        ? ''
        : block(i18n.t('example.output'), ' ajd-example-output', 'text', example.output);
    return `<details class="ajd-accordion ajd-example-item" id="${escapeHtml(anchor)}"${open}><summary><h4 class="ajd-example-name">${icon('example', true)}<span>${lineHtml(example.title)}</span></h4><span class="ajd-example-runtime" data-runtime="${example.runtime}"${own}>${i18n.t(`example.runtime.${example.runtime}`)}</span></summary>
${text(file, example.description, `${anchor}-`)}${sources.join('')}${output}${text(file, example.notes ?? '', `${anchor}-notes-`)}</details>`;
  };
  const html = files
    .map((file) => {
      const anchor = exampleFileAnchor(file);
      // One file for the page: the section title is enough.
      const title =
        files.length === 1
          ? ''
          : `<h3 class="ajd-example-file-title">${lineHtml(fileTitle(file))} <code class="ajd-example-place">${escapeHtml(placeOf(site, file))}</code></h3>`;
      return `<section class="ajd-example-file" id="${escapeHtml(anchor)}"${foreign}>${title}${text(file, file.intro, `${anchor}-`)}${file.examples.map((example) => exampleHtml(file, example)).join('')}</section>`;
    })
    .join('\n');
  const titles = files.map((file) => commentMarkdownText(fileTitle(file), []));
  const children: ITocEntry[] =
    files.length > 1
      ? files.map((file, index) => {
          const label = titles[index] ?? '';
          const same = titles.filter((other) => other === label).length > 1;
          return {
            id: exampleFileAnchor(file),
            label: same ? `${label} (${placeOf(site, file)})` : label,
          };
        })
      : (files[0]?.examples ?? []).map((example) => ({
          id: exampleAnchor(example.id),
          label: commentMarkdownText(example.title, []),
        }));
  return {
    html,
    toc: { id: 'examples', label: i18n.text('section.examples'), children, plain: true },
  };
}
