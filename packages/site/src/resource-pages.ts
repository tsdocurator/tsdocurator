/**
 * @fileoverview
 * @summary Writes the resource pages of the site: one page for each Markdown document, and the list of all of them (milestone M8).
 * @description
 * A resource page has the anatomy of the other pages: the sidebar lists the resources by
 * folder, the main column shows the document, and the rail shows its headings. The layout
 * adds to the document by its type:
 *
 * | Type                                   | Adds                                                    |
 * | -------------------------------------- | ------------------------------------------------------- |
 * | `architecture`, `conventions`, `guide` | numbers on the sections, unless the headings have them  |
 * | `plan`, `milestones`                   | a table of the status of each section                   |
 * | `roadmap`                              | the status table, and a timeline of the sections        |
 * | `tutorial`                             | numbered steps, and the list of the steps               |
 * | `changelog`                            | the list of the versions                                |
 * | `document`                             | nothing                                                 |
 *
 * In a target locale, the page shows the translation of the whole file, or the document with
 * the translations of its text parts from the catalog (`resource-i18n.ts`). A section has the
 * same id in every locale. The status of a section comes from the source text.
 *
 * Links in a document go to the pages of the site: another resource to its page, an image
 * to its copy, a source file to the page of its module, and a `{@link}` tag to the page of
 * the symbol.
 *
 * @example
 * Write the pages of a site
 * ```ts
 * for (const page of site.plan.resources.values()) files.set(page.path, resourcePage(site, page));
 * ```
 * @author MathAid
 */

import { resolveReference } from '@tsdocurator/core/linker';
import type { IResource } from '@tsdocurator/core/model';
import {
  renderMarkdown,
  type IMarkdownHeading,
  type IRenderedMarkdown,
} from '@tsdocurator/resources';

import { escapeHtml, escapeUrl } from './html.ts';
import {
  icon,
  layout,
  localHrefOf,
  localePath,
  titleHtml,
  type ISiteContext,
  type ITocEntry,
} from './pages.ts';
import type { IResourcePage } from './plan.ts';
import {
  fallbackAttributes,
  langAttributes,
  markdownTranslation,
  resourceTitle,
  titleTextHtml,
} from './resource-i18n.ts';
import { relativeUrl } from './urls.ts';

/**
 * @summary The rendered documents, by plan and page path: a page and the search index both need them.
 * @type {WeakMap<object, Map<string, IRenderedMarkdown>>}
 */
const rendered = new WeakMap<object, Map<string, IRenderedMarkdown>>();

/**
 * @summary The rendered source of each document, with no links: its section ids and its statuses are the same in every locale.
 * @type {WeakMap<IResource, IRenderedMarkdown>}
 */
const sources = new WeakMap<IResource, IRenderedMarkdown>();

/**
 * @summary The ids of the layout, which no heading of a document can take.
 * @type {readonly string[]}
 */
const RESERVED_IDS: readonly string[] = [
  'main',
  'tdc-nav',
  'tdc-rail',
  'tdc-tree',
  'tdc-search-input',
  'resource',
];

/**
 * @summary The ids of the sections that the overview adds after the README.
 * @type {readonly string[]}
 */
const OVERVIEW_IDS: readonly string[] = ['packages', 'news'];

/**
 * @summary Renders the source of a document one time, for the locales.
 * @param {IResource} resource The resource.
 * @returns {IRenderedMarkdown} The HTML, with the addresses as written, and the headings.
 */
function renderSource(resource: IResource): IRenderedMarkdown {
  let out = sources.get(resource);
  if (out === undefined) {
    out = renderMarkdown(resource.body, { dropTitle: true, reservedIds: RESERVED_IDS });
    sources.set(resource, out);
  }
  return out;
}

/**
 * @summary The icon of each layout.
 * @type {Readonly<Record<string, string>>}
 */
const TYPE_ICONS: Readonly<Record<string, string>> = {
  /** A plain document. */
  document: 'resource',
  /** An architecture. */
  architecture: 'hierarchy',
  /** A plan. */
  plan: 'milestone',
  /** A roadmap. */
  roadmap: 'milestone',
  /** Milestones. */
  milestones: 'milestone',
  /** Conventions. */
  conventions: 'resource',
  /** A tutorial. */
  tutorial: 'resources',
  /** A changelog. */
  changelog: 'changelog',
  /** A guide. */
  guide: 'resources',
};

/**
 * @summary The words of a status line, and the state they mean, in order of priority.
 * @type {ReadonlyArray<readonly [RegExp, string]>}
 */
const STATES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(in progress|partly|partial|started|ongoing)\b/i, 'active'],
  [/\b(done|met|built|complete|completed|accepted|shipped|released)\b/i, 'done'],
  [/\b(blocked|dropped|rejected|cancell?ed|superseded)\b/i, 'blocked'],
  [/\b(planned|draft|todo|to do|not started|proposed|open)\b/i, 'planned'],
];

/**
 * @summary Removes the tags from HTML and decodes the common entities.
 * @param {string} html The HTML.
 * @returns {string} The text.
 */
function textOf(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

/**
 * @summary Returns the URL of a `{@link}` tag of a document.
 * @param {ISiteContext} site The site.
 * @param {string} from The output path of the page that shows the document.
 * @param {string} text The reference, such as `Queue#peek`.
 * @param {string} [project] The project whose folder has the document.
 * @returns {string | undefined} The URL, or `undefined` when the site has no page for it.
 * @internal
 */
export function referenceUrl(
  site: ISiteContext,
  from: string,
  text: string,
  project?: string,
): string | undefined {
  const found = resolveReference(site.model, text, project).target;
  if (found?.url !== undefined) {
    return found.url;
  }
  const path = found === undefined ? undefined : site.plan.pathOf(found);
  return path === undefined ? undefined : relativeUrl(from, path);
}

/**
 * @summary Makes the entries of "On this page" from the headings of a document.
 * @param {ISiteContext} site The site.
 * @param {IRenderedMarkdown} out The rendered document.
 * @returns {ITocEntry[]} One entry for each `##` heading, with its `###` headings.
 * @internal
 */
export function documentToc(site: ISiteContext, out: IRenderedMarkdown): ITocEntry[] {
  const toc: ITocEntry[] = [];
  for (const heading of out.headings) {
    const lang = headingLang(site, out, heading);
    const mark = lang === undefined ? {} : { lang };
    if (heading.level === 2) {
      toc.push({ id: heading.id, label: heading.text, children: [], plain: true, ...mark });
    } else if (heading.level === 3 && toc.length > 0) {
      const last = toc[toc.length - 1] as ITocEntry;
      toc[toc.length - 1] = {
        ...last,
        children: [...(last.children ?? []), { id: heading.id, label: heading.text, ...mark }],
      };
    }
  }
  return toc;
}

/**
 * @summary Writes a rendered document, with the mark of a document that has no translation.
 * @param {ISiteContext} site The site.
 * @param {IRenderedMarkdown} out The rendered document.
 * @param {string} [className] More classes. Default: none.
 * @returns {string} The HTML.
 * @internal
 */
export function documentHtml(site: ISiteContext, out: IRenderedMarkdown, className = ''): string {
  return `<div class="tdc-document${className === '' ? '' : ` ${className}`}"${isFallback(out) ? fallbackAttributes(site.i18n) : ''}>
${out.html}</div>`;
}

/**
 * @summary Renders the document of a resource page once for each plan, with the links of the site.
 *
 * @description
 * The function keeps the result, so the page and the search index render the document
 * only once. The `#` heading at the start is left out: the page shows the title. In a target
 * locale, the document is the translation of the whole file, else the source with the
 * translations of its parts.
 *
 * @example
 * Example 1: The headings of a resource
 * ```ts
 * renderResource(site, page).headings.filter((heading) => heading.level === 2);
 * ```
 *
 * @example
 * Example 2: The HTML of a resource
 * ```ts
 * renderResource(site, page).html;
 * ```
 *
 * @param {ISiteContext} site The site.
 * @param {IResourcePage} page The page.
 * @returns {IRenderedMarkdown} The HTML and the headings.
 *
 * @internal
 */
export function renderResource(site: ISiteContext, page: IResourcePage): IRenderedMarkdown {
  let cache = rendered.get(site.plan);
  if (cache === undefined) {
    cache = new Map();
    rendered.set(site.plan, cache);
  }
  const known = cache.get(page.path);
  if (known !== undefined) {
    return known;
  }
  const { resource } = page;
  const target = site.locale !== site.i18n.source;
  const file = target ? resource.translations[site.locale] : undefined;
  const translation =
    file === undefined ? markdownTranslation(site.i18n, resource.path) : undefined;
  const out = renderMarkdown(file?.body ?? resource.body, {
    dropTitle: true,
    ...(translation === undefined ? {} : { translation }),
    ...(file === undefined ? {} : { sourceHeadings: renderSource(resource).headings }),
    href: (href) => localHrefOf(site, page.path, file?.path ?? resource.path, href),
    reference: (text) => referenceUrl(site, page.path, text, resource.project),
    reservedIds:
      page.path === site.plan.overview ? [...RESERVED_IDS, ...OVERVIEW_IDS] : RESERVED_IDS,
  });
  cache.set(page.path, out);
  return out;
}

/**
 * @summary Splits rendered HTML into its `<h2>` sections: the id of each heading and the HTML up to the next one.
 * @param {string} html The HTML.
 * @returns {Array<[id: string, html: string]>} The sections, in order.
 */
function sectionsOf(html: string): Array<[id: string, html: string]> {
  const parts = html.split(/(?=<h2 id=")/);
  return parts
    .filter((part) => part.startsWith('<h2 id="'))
    .map((part) => [/^<h2 id="([^"]*)"/.exec(part)?.[1] ?? '', part]);
}

/**
 * @summary Finds the status of a section in its text: the words after "Status" and a colon.
 * @param {string} html The HTML of the section.
 * @returns {[text: string, state: string] | undefined} The status as written, and its state.
 */
function statusOf(html: string): [text: string, state: string] | undefined {
  const text = textOf(html);
  const match = /\bstatus\b[^:\n]{0,40}:\s*([^\n.;]{1,60})/i.exec(text);
  if (match === null) {
    return undefined;
  }
  const written = (match[1] as string).trim().replace(/\s+/g, ' ');
  const state = STATES.find(([pattern]) => pattern.test(written))?.[1] ?? 'other';
  return [written, state];
}

/**
 * @summary Returns the language of a heading, when it is not the language of the page.
 * @param {ISiteContext} site The site.
 * @param {IRenderedMarkdown} out The rendered document.
 * @param {IMarkdownHeading} heading The heading.
 * @returns {string | undefined} The source language for a heading with no translation.
 */
function headingLang(
  site: ISiteContext,
  out: IRenderedMarkdown,
  heading: IMarkdownHeading,
): string | undefined {
  // A document with no translation at all has no marks on its headings.
  return heading.untranslated === true || isFallback(out) ? site.i18n.source : undefined;
}

/**
 * @summary Tells if a whole document is in the source language, on a page in another language.
 * @param {IRenderedMarkdown} out The rendered document.
 * @returns {boolean} `true` when it has text, and no part of it has a translation.
 */
function isFallback(out: IRenderedMarkdown): boolean {
  return out.parts !== undefined && out.parts.translated === 0 && out.parts.untranslated > 0;
}

/**
 * @summary Writes the parts that the layout of a resource adds before the document, and the class of the document.
 * @param {ISiteContext} site The site.
 * @param {IResource} resource The resource.
 * @param {IRenderedMarkdown} out The rendered document.
 * @returns {[before: string, className: string]} The HTML before the document and the classes of the document.
 */
function layoutParts(
  site: ISiteContext,
  resource: IResource,
  out: IRenderedMarkdown,
): [before: string, className: string] {
  const t = site.i18n.t;
  const target = site.locale !== site.i18n.source;
  const h2 = out.headings.filter((heading) => heading.level === 2);
  const link = (heading: IMarkdownHeading): string =>
    `<a href="#${escapeUrl(heading.id)}"${langAttributes(headingLang(site, out, heading))}>${escapeHtml(heading.text)}</a>`;
  const list = (title: string, ordered: boolean, className: string): string => {
    const tag = ordered ? 'ol' : 'ul';
    const items = h2.map((heading) => `<li>${link(heading)}</li>`).join('');
    return h2.length === 0
      ? ''
      : `<nav class="${className}" aria-label="${escapeHtml(site.i18n.text(title))}"><h2 class="tdc-panel-title">${t(title)}</h2><${tag}>${items}</${tag}></nav>`;
  };
  switch (resource.type) {
    case 'architecture':
    case 'conventions':
    case 'guide': {
      // Number the sections only when the author did not.
      const numbered = h2.filter((heading) => /^\d/.test(heading.text)).length;
      return ['', numbered * 2 >= h2.length ? '' : 'tdc-numbered'];
    }
    case 'plan':
    case 'roadmap':
    case 'milestones': {
      const rows = sectionsOf((target ? renderSource(resource) : out).html)
        .map(([id, html]) => {
          const heading = h2.find((each) => each.id === id);
          const status = statusOf(html);
          if (heading === undefined || status === undefined) {
            return '';
          }
          // The status is found in the source text, so another locale shows the word for its state.
          const [written, state] = status;
          const text =
            target && state !== 'other' ? t(`resource.state.${state}`) : escapeHtml(written);
          const lang = langAttributes(target && state === 'other' ? site.i18n.source : undefined);
          return `<tr><th scope="row">${link(heading)}</th><td><span class="tdc-status" data-state="${state}"${lang}>${text}</span></td></tr>`;
        })
        .filter((row) => row !== '')
        .join('');
      const table =
        rows === ''
          ? ''
          : `<section class="tdc-status-table" aria-labelledby="tdc-status-title"><h2 class="tdc-panel-title" id="tdc-status-title">${t('resource.statusTitle')}</h2><div class="tdc-table-wrap" tabindex="0"><table class="tdc-table"><thead><tr><th scope="col">${t('resource.section')}</th><th scope="col">${t('overview.status')}</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
      return [table, resource.type === 'roadmap' ? 'tdc-timeline' : ''];
    }
    case 'tutorial':
      return [list('resource.steps', true, 'tdc-steps-list'), 'tdc-steps'];
    case 'changelog':
      return [list('resource.versions', false, 'tdc-versions'), 'tdc-changelog'];
    default:
      return ['', ''];
  }
}

/**
 * @summary Groups the resources by folder, in path order, for the sidebar and the list page.
 * @param {ISiteContext} site The site.
 * @returns {Map<string, IResourcePage[]>} The pages, by folder; the root folder is `''`.
 */
function byFolder(site: ISiteContext): Map<string, IResourcePage[]> {
  const groups = new Map<string, IResourcePage[]>();
  for (const page of site.plan.resources.values()) {
    const slash = page.resource.path.lastIndexOf('/');
    const folder = slash < 0 ? '' : page.resource.path.slice(0, slash);
    groups.set(folder, [...(groups.get(folder) ?? []), page]);
  }
  return new Map([...groups].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/**
 * @summary Writes the sidebar of a resource page: the resources, by folder.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @returns {string} The HTML.
 */
function resourceSidebar(site: ISiteContext, path: string): string {
  const url = (to: string): string => escapeUrl(relativeUrl(path, to));
  const index = site.plan.resourceIndex;
  let html =
    index === undefined
      ? ''
      : `<a class="tdc-side-overview" href="${url(index)}"${index === path ? ' aria-current="page"' : ''}>${icon('resources')}<span>${site.i18n.t('resources.title')}</span></a>`;
  for (const [folder, pages] of byFolder(site)) {
    const items = pages
      .map((page) => {
        const current = page.path === path ? ' aria-current="page"' : '';
        return `<li><a href="${url(page.path)}"${current}>${icon('resource', true)}<span>${titleTextHtml(resourceTitle(site.i18n, page.resource))}</span></a></li>`;
      })
      .join('');
    const label =
      folder === '' ? site.i18n.t('resources.root') : `<code>${escapeHtml(folder)}</code>`;
    html += `<section class="tdc-side-group"><h2>${icon('modules')}<span>${label}</span></h2><ul class="tdc-side-list tdc-side-docs">${items}</ul></section>`;
  }
  return html;
}

/**
 * @summary Writes the page of one resource.
 *
 * @description
 * The page has the title of the resource with the icon of its layout, the parts of the
 * layout, the document and a line with its source file. In a target locale, a document with
 * no translation has the language, the direction and the "not translated" note of a fallback.
 * A whole-file translation that is older than its source has a notice with a link to it.
 *
 * @example
 * Example 1: One page
 * ```ts
 * resourcePage(site, site.plan.resources.get('docs/GUIDE.md')!);
 * ```
 *
 * @example
 * Example 2: Every page
 * ```ts
 * for (const page of site.plan.resources.values()) files.set(page.path, resourcePage(site, page));
 * ```
 *
 * @param {ISiteContext} site The site.
 * @param {IResourcePage} page The page.
 * @returns {string} The HTML document.
 *
 * @public
 */
export function resourcePage(site: ISiteContext, page: IResourcePage): string {
  const { resource } = page;
  const out = renderResource(site, page);
  const t = site.i18n.t;
  const [before, className] = layoutParts(site, resource, out);
  const { source } = site.i18n;
  const title = resourceTitle(site.i18n, resource);
  const file = site.locale === source ? undefined : resource.translations[site.locale];
  const outdated =
    file?.state === 'outdated'
      ? `<div class="tdc-callout" data-callout="outdated"><p>${t(
          'resource.outdated',
          {},
          {
            link: `<a href="${escapeUrl(relativeUrl(page.path, localePath(site, page.path, source)))}" hreflang="${escapeHtml(source)}">${t('resource.readSource')}</a>`,
          },
        )}</p></div>\n`
      : '';
  const kind = `<p class="tdc-kind">${t(`resource.type.${resource.type}`)}</p>`;
  const crumbs = [
    { label: site.i18n.text('nav.overview'), path: site.plan.overview },
    ...(site.plan.resourceIndex === undefined
      ? []
      : [{ label: site.i18n.text('resources.title'), path: site.plan.resourceIndex }]),
    { label: title.text },
  ];
  return layout(site, {
    path: page.path,
    title: title.text,
    crumbs,
    resource: true,
    sidebar: resourceSidebar(site, page.path),
    main: `<article class="tdc-resource" id="resource">
${kind}${titleHtml([TYPE_ICONS[resource.type] ?? 'resource'], titleTextHtml(title), '', false)}
${outdated}${before}${documentHtml(site, out, className)}
<p class="tdc-source-line">${t('resource.source', {}, { path: `<code>${escapeHtml(file?.path ?? resource.path)}</code>` })}</p>
</article>`,
    toc: documentToc(site, out),
  });
}

/**
 * @summary Writes the list of all resources, by folder.
 *
 * @description
 * Each folder is a section with a table of its resources: the title with a link, the type
 * and the file. The page is at `<version>/<locale>/resources.html`.
 *
 * @example
 * Example 1: The list page of a site with resources
 * ```ts
 * if (site.plan.resourceIndex !== undefined) files.set(site.plan.resourceIndex, resourceIndexPage(site));
 * ```
 *
 * @example
 * Example 2: Its sections
 * ```ts
 * resourceIndexPage(site).match(/<section id="[^"]+"/g);
 * ```
 *
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML document.
 *
 * @public
 */
export function resourceIndexPage(site: ISiteContext): string {
  const path = site.plan.resourceIndex as string;
  const t = site.i18n.t;
  const toc: ITocEntry[] = [];
  let sections = '';
  let count = 0;
  for (const [folder, pages] of byFolder(site)) {
    count += 1;
    const id = `folder-${count}`;
    const label = folder === '' ? site.i18n.text('resources.root') : folder;
    toc.push({ id, label });
    const rows = pages
      .map(
        (page) =>
          `<tr><th scope="row">${icon('resource', true)} <a href="${escapeUrl(relativeUrl(path, page.path))}">${titleTextHtml(resourceTitle(site.i18n, page.resource))}</a></th><td>${t(`resource.type.${page.resource.type}`)}</td><td><code>${escapeHtml(page.resource.path)}</code></td></tr>`,
      )
      .join('');
    const heading = folder === '' ? t('resources.root') : `<code>${escapeHtml(folder)}</code>`;
    sections += `<section id="${id}"><h2 class="tdc-section-title">${icon('modules')}${heading}</h2>
<div class="tdc-table-wrap" tabindex="0"><table class="tdc-table"><thead><tr><th scope="col">${t('resources.document')}</th><th scope="col">${t('resources.type')}</th><th scope="col">${t('resources.file')}</th></tr></thead><tbody>${rows}</tbody></table></div></section>\n`;
  }
  return layout(site, {
    path,
    title: site.i18n.text('resources.title'),
    crumbs: [
      { label: site.i18n.text('nav.overview'), path: site.plan.overview },
      { label: site.i18n.text('resources.title') },
    ],
    resource: true,
    sidebar: resourceSidebar(site, path),
    main: `<article class="tdc-resources">${titleHtml(['resources'], t('resources.title'), '', false)}
${sections}</article>`,
    toc,
  });
}
