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
 * The HTML is source code with no Run button: tsdocurator does not run examples (P-032). When the
 * config has a runner server, `data-runner`, `data-sandbox`, `data-environment` and `data-play` tell the script
 * of the playground which examples can run (see `playground.ts`). The accordions start closed on
 * a page with many examples, and a link to an example opens it.
 *
 * @example
 * Add the section to a page
 * ```ts
 * const examples = examplesSection(site, '@webkrnl/core', page.path);
 * if (examples !== undefined) parts.push(examples.html);
 * ```
 * @author MathAid
 */

import { resolveReference } from '@tsdocurator/core/linker';
import type { IExample, IExampleFile, TModuleId } from '@tsdocurator/core/model';
import {
  commentMarkdownText,
  highlightCode,
  renderCommentMarkdown,
  renderMarkdown,
} from '@tsdocurator/resources';

import { escapeHtml, escapeUrl } from './html.ts';
import { hrefOf, icon, localHrefOf, type ISiteContext, type ITocEntry } from './pages.ts';
import { exampleAnchor, exampleFileAnchor } from './plan.ts';
import {
  exampleFileTitle,
  exampleParts,
  fallbackAttributes,
  langAttributes,
  lineText,
  markdownTranslation,
  type ILineText,
} from './resource-i18n.ts';
import { relativeUrl } from './urls.ts';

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
 * @param {ILineText} line The line.
 * @param {string} source The source language, for a line with no translation.
 * @param {boolean} html Keeps the formatting elements of the line: `false` for a translation (R-21).
 * @returns {string} The HTML.
 */
function lineHtml(line: ILineText, source: string, html: boolean): string {
  const text = renderCommentMarkdown(line.markdown, { parts: [], html }).replace(
    /^<p>|<\/p>$/g,
    '',
  );
  return line.fallback ? `<span${langAttributes(source)}>${text}</span>` : text;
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
 * In a target locale, the titles and the texts come from the catalog, and the code stays as
 * it is. A file with no translation at all has the language, the direction and the "not
 * translated" note of a fallback one time, and the labels of tsdocurator in it have the language
 * of the page. In a file with some translations, each part that has none is marked.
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
 * @param {TModuleId} id The module of the page.
 * @param {string} path The output path of the page.
 * @returns {IExamplesSection | undefined} The section, or `undefined` when the page has no examples.
 *
 * @internal
 */
export function examplesSection(
  site: ISiteContext,
  id: TModuleId,
  path: string,
): IExamplesSection | undefined {
  const files = (site.plan.examples.get(id) ?? []).filter((file) => file.examples.length > 0);
  if (files.length === 0) {
    return undefined;
  }
  const { i18n } = site;
  const target = site.locale !== i18n.source;
  // The files with text, none of which has a translation: the whole file is marked.
  const foreign = new Set(
    files.filter((file) => {
      const parts = target ? exampleParts(file) : [];
      return (
        parts.length > 0 && parts.every((part) => i18n.markdown(file.path, part) === undefined)
      );
    }),
  );
  // The labels of tsdocurator, inside a file that is in the source language.
  const own = (file: IExampleFile): string =>
    foreign.has(file) ? langAttributes(site.locale) : '';
  const line = (file: IExampleFile, markdown: string): string => {
    const text = lineText(i18n, file.path, markdown);
    // A file in the source language has the language already.
    const fallback = text.fallback && !foreign.has(file);
    return lineHtml({ ...text, fallback }, i18n.source, !target || text.fallback);
  };
  const label = (file: IExampleFile, markdown: string): string =>
    commentMarkdownText(lineText(i18n, file.path, markdown).markdown, []);
  const labelLang = (file: IExampleFile, markdown: string): Pick<ITocEntry, 'lang'> =>
    lineText(i18n, file.path, markdown).fallback ? { lang: i18n.source } : {};
  const text = (file: IExampleFile, markdown: string, idPrefix: string): string => {
    if (markdown === '') {
      return '';
    }
    const translation = foreign.has(file) ? undefined : markdownTranslation(i18n, file.path);
    const out = renderMarkdown(markdown, {
      href: (href) => localHrefOf(site, path, file.path, href),
      reference: (reference) => {
        const found = resolveReference(site.model, reference, file.project).target;
        return found === undefined ? undefined : hrefOf(site, path, found);
      },
      idPrefix,
      ...(translation === undefined ? {} : { translation }),
    });
    const mark =
      out.parts?.translated === 0 && out.parts.untranslated > 0 ? fallbackAttributes(i18n) : '';
    return `<div class="tdc-document tdc-example-text"${mark}>${out.html}</div>`;
  };
  const block = (
    file: IExampleFile,
    name: string,
    className: string,
    language: string,
    code: string,
    attributes = '',
  ): string =>
    `<figure class="tdc-example-block${className}"${attributes}><figcaption${own(file)}>${name}</figcaption><pre class="tdc-code" tabindex="0"${language === '' ? '' : ` data-language="${escapeHtml(language)}"`}><code>${highlightCode(code, language)}</code></pre></figure>`;
  const count = files.reduce((sum, file) => sum + file.examples.length, 0);
  const open = count <= OPEN_EXAMPLES ? ' open' : '';
  const exampleHtml = (file: IExampleFile, example: IExample): string => {
    const anchor = exampleAnchor(example.id);
    const sources = example.files.map((source) =>
      block(
        file,
        `<code>${escapeHtml(source.name)}</code>`,
        '',
        source.language,
        source.code,
        ` data-file="${escapeHtml(source.name)}"`,
      ),
    );
    const runtimes = site.playground?.runtimesOf(example.runtime) ?? [];
    const play =
      runtimes.length === 0 || sources.length === 0
        ? ''
        : ` data-play="${escapeHtml(runtimes.join(' '))}"`;
    const output =
      example.output === undefined || example.output === ''
        ? ''
        : block(
            file,
            i18n.t(play === '' ? 'example.output' : 'example.expected'),
            ' tdc-example-output',
            'text',
            example.output,
          );
    return `<details class="tdc-accordion tdc-example-item" id="${escapeHtml(anchor)}"${play}${open}><summary><h4 class="tdc-example-name">${icon('example', true)}<span>${line(file, example.title)}</span></h4><span class="tdc-example-runtime" data-runtime="${example.runtime}"${own(file)}>${i18n.t(`example.runtime.${example.runtime}`)}</span></summary>
${text(file, example.description, `${anchor}-`)}${sources.join('')}${output}${text(file, example.notes ?? '', `${anchor}-notes-`)}</details>`;
  };
  const html = files
    .map((file) => {
      const anchor = exampleFileAnchor(file);
      // One file for the page: the section title is enough.
      const title =
        files.length === 1
          ? ''
          : `<h3 class="tdc-example-file-title">${line(file, exampleFileTitle(file))} <code class="tdc-example-place">${escapeHtml(placeOf(site, file))}</code></h3>`;
      const environment = site.playground?.environmentOf(file.path);
      const runner =
        site.playground === undefined
          ? ''
          : ` data-runner="${escapeHtml(site.playground.server)}"${
              site.playground.sandbox === undefined
                ? ''
                : ` data-sandbox="${escapeHtml(site.playground.sandbox)}"`
            }${
              environment === undefined
                ? ''
                : ` data-environment="${escapeUrl(relativeUrl(path, environment.path))}" data-environment-hash="${environment.hash}"`
            }`;
      return `<section class="tdc-example-file" id="${escapeHtml(anchor)}"${runner}${foreign.has(file) ? fallbackAttributes(i18n) : ''}>${title}${text(file, file.intro, `${anchor}-`)}${file.examples.map((example) => exampleHtml(file, example)).join('')}</section>`;
    })
    .join('\n');
  const titles = files.map((file) => label(file, exampleFileTitle(file)));
  const children: ITocEntry[] =
    files.length > 1
      ? files.map((file, index) => {
          const title = titles[index] ?? '';
          const same = titles.filter((other) => other === title).length > 1;
          return {
            id: exampleFileAnchor(file),
            label: same ? `${title} (${placeOf(site, file)})` : title,
            ...labelLang(file, exampleFileTitle(file)),
          };
        })
      : files.flatMap((file) =>
          file.examples.map((example) => ({
            id: exampleAnchor(example.id),
            label: label(file, example.title),
            ...labelLang(file, example.title),
          })),
        );
  return {
    html,
    toc: { id: 'examples', label: i18n.text('section.examples'), children, plain: true },
  };
}
