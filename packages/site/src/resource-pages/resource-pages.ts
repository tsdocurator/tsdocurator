/**
 * @fileoverview
 * @summary Writes the resource pages of the site: one page for each Markdown document, and the list of all of them (milestone M8).
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { resolveReference } from '@tsdocurator/core/linker';
import { RESOURCE_TYPE, type IResource } from '@tsdocurator/core/model';
import {
  renderMarkdown,
  type IMarkdownHeading,
  type IRenderedMarkdown,
} from '@tsdocurator/resources';

import { currentAttribute, escapeHtml, escapeUrl } from '../html/index.ts';
import { layout, titleHtml } from '../layout/index.ts';
import type { ITocEntry } from '../layout/layout.types.ts';
import { icon, localePath, localHrefOf } from '../page-context/index.ts';
import type { IResourcePage } from '../plan/plan.types.ts';
import {
  fallbackAttributes,
  langAttributes,
  markdownTranslation,
  resourceTitle,
  titleTextHtml,
} from '../resource-i18n/index.ts';
import type { ISiteContext } from '../site.types.ts';
import { relativeUrl } from '../urls/index.ts';
import { OVERVIEW_IDS, RESERVED_IDS, STATES, TYPE_ICONS } from './resource-pages.const.ts';
import { byFolder, headingLang, isFallback, sectionsOf, textOf } from './resource-pages.utils.ts';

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
    case RESOURCE_TYPE.ARCHITECTURE:
    case RESOURCE_TYPE.CONVENTIONS:
    case RESOURCE_TYPE.GUIDE: {
      // Number the sections only when the author did not.
      const numbered = h2.filter((heading) => /^\d/.test(heading.text)).length;
      return ['', numbered * 2 >= h2.length ? '' : 'tdc-numbered'];
    }
    case RESOURCE_TYPE.PLAN:
    case RESOURCE_TYPE.ROADMAP:
    case RESOURCE_TYPE.MILESTONES: {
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
      return [table, resource.type === RESOURCE_TYPE.ROADMAP ? 'tdc-timeline' : ''];
    }
    case RESOURCE_TYPE.TUTORIAL:
      return [list('resource.steps', true, 'tdc-steps-list'), 'tdc-steps'];
    case RESOURCE_TYPE.CHANGELOG:
      return [list('resource.versions', false, 'tdc-versions'), 'tdc-changelog'];
    default:
      return ['', ''];
  }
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
      : `<a class="tdc-side-overview" href="${url(index)}"${currentAttribute(index === path)}>${icon('resources')}<span>${site.i18n.t('resources.title')}</span></a>`;
  for (const [folder, pages] of byFolder(site)) {
    const items = pages
      .map((page) => {
        const current = currentAttribute(page.path === path);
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
