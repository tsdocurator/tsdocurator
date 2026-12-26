/**
 * @fileoverview
 * @summary Writes the overview page: the landing page of the config, or the README of the root, and the table of the packages.
 * @description
 * The overview is the first page of each version and language, at `<version>/<locale>/index.html`.
 * Its content comes from the first of these that the site has:
 *
 * 1. The landing page of the config (`landing`): a Markdown file, or an HTML file. The HTML goes
 *    into the page as the owner wrote it, with its local addresses changed to the addresses of
 *    the site.
 * 2. The README of the workspace root.
 * 3. The title of the site.
 *
 * ```text
 *   +--------------------------------------------------+
 *   | header, package bar                              |
 *   +---------+--------------------------+-------------+
 *   | sidebar | landing page or README   | On this page|
 *   |         | Packages (table)         | Appearance  |
 *   |         | News                     |             |
 *   +---------+--------------------------+-------------+
 *   With the layout "wide", the page takes the whole width.
 * ```
 *
 * @example
 * Write the overview of a site
 * ```ts
 * files.set(site.plan.overview, overviewPage(site));
 * ```
 * @author MathAid
 */

import { markdownLinks, renderHtml, renderMarkdown } from '@tsdocurator/resources';

import { escapeHtml, escapeUrl } from './html.ts';
import {
  icon,
  layout,
  localHrefOf,
  titleHtml,
  type ISiteContext,
  type ITocEntry,
} from './pages.ts';
import { resourceTitle, titleTextHtml } from './resource-i18n.ts';
import { documentHtml, documentToc, referenceUrl, renderResource } from './resource-pages.ts';
import { relativeUrl } from './urls.ts';

/**
 * @summary The content that the overview starts with.
 */
interface IIntroduction {
  /** The HTML, with its title. */
  readonly html: string;
  /** The entries of "On this page". */
  readonly toc: readonly ITocEntry[];
}

/**
 * @summary The ids that a heading of a landing page cannot take.
 * @type {readonly string[]}
 */
const RESERVED_IDS: readonly string[] = [
  'main',
  'tdc-nav',
  'tdc-rail',
  'tdc-tree',
  'tdc-search-input',
  'packages',
  'news',
];

/**
 * @summary Writes the title of the site as the title of the page.
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML.
 */
function siteTitle(site: ISiteContext): string {
  return titleHtml([], escapeHtml(site.title), '', false);
}

/**
 * @summary Writes the landing page of the config.
 * @param {ISiteContext} site The site.
 * @returns {IIntroduction | undefined} The content, or `undefined` when the config has no landing page.
 */
function landingPage(site: ISiteContext): IIntroduction | undefined {
  const { landing } = site.model;
  if (landing === undefined) {
    return undefined;
  }
  const { overview } = site.plan;
  const text = landing.translations[site.locale] ?? landing;
  const links = {
    href: (href: string) => localHrefOf(site, overview, text.path, href),
    reference: (target: string) => referenceUrl(site, overview, target),
  };
  if (landing.format === 'html') {
    const title = /<h1[\s>]/i.test(text.body) ? '' : `${siteTitle(site)}\n`;
    return {
      html: `${title}<div class="tdc-landing">\n${renderHtml(text.body, links)}\n</div>`,
      toc: [],
    };
  }
  const out = renderMarkdown(text.body, { dropTitle: true, ...links, reservedIds: RESERVED_IDS });
  const { title } = markdownLinks(text.body);
  return {
    html: `${title === undefined ? siteTitle(site) : titleHtml([], escapeHtml(title), '', false)}
${documentHtml(site, out)}`,
    toc: documentToc(site, out),
  };
}

/**
 * @summary Writes the README of the workspace root.
 * @param {ISiteContext} site The site.
 * @returns {IIntroduction | undefined} The content, or `undefined` when the site does not have the README.
 */
function readmePage(site: ISiteContext): IIntroduction | undefined {
  const resource = site.plan.resources.get('README.md')?.resource;
  if (resource === undefined || site.landing?.readme === false) {
    return undefined;
  }
  const out = renderResource(site, { path: site.plan.overview, resource });
  return {
    html: `${titleHtml([], titleTextHtml(resourceTitle(site.i18n, resource)), '', false)}
${documentHtml(site, out)}`,
    toc: documentToc(site, out),
  };
}

/**
 * @summary Writes the table of the packages, with their roles and status.
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML of the section.
 */
function packagesHtml(site: ISiteContext): string {
  const t = site.i18n.t;
  const rows = site.model.projects
    .map((project) => {
      const name = `<code>${escapeHtml(project.info.name)}</code>`;
      const link =
        project.status === 'documented'
          ? `<a href="${escapeUrl(relativeUrl(site.plan.overview, site.plan.projectPath(project)))}">${name}</a>`
          : name;
      const description =
        project.info.manifest.description === undefined
          ? ''
          : escapeHtml(project.info.manifest.description);
      return `<tr><th scope="row">${icon('package', true)} ${link}</th><td>${t(`role.${project.info.role}`)}</td><td>${t(`status.${project.status}`)}</td><td>${description}</td></tr>`;
    })
    .join('');
  return `<section id="packages"><h2 class="tdc-section-title">${icon('packages')}${t('section.packages')}</h2>
<div class="tdc-table-wrap" tabindex="0"><table class="tdc-table"><thead><tr><th scope="col">${t('overview.package')}</th><th scope="col">${t('overview.role')}</th><th scope="col">${t('overview.status')}</th><th scope="col">${t('overview.description')}</th></tr></thead><tbody>${rows}</tbody></table></div>
</section>`;
}

/**
 * @summary Writes the overview page: the landing page or the README, and the projects of the workspace with their roles and status.
 *
 * @description
 * The options of `site.landing` can hide the table of the packages, and set the layout.
 * An HTML landing page takes the whole width by default.
 *
 * @example
 * Example 1: The overview of a version
 * ```ts
 * files.set(site.plan.overview, overviewPage(site));
 * ```
 *
 * @example
 * Example 2: Only the landing page
 * ```ts
 * overviewPage({ ...site, landing: { packages: false } }).includes('id="packages"'); // false
 * ```
 *
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML document.
 *
 * @public
 */
export function overviewPage(site: ISiteContext): string {
  const introduction = landingPage(site) ?? readmePage(site) ?? { html: siteTitle(site), toc: [] };
  const hasPackages = site.landing?.packages !== false;
  const isWide =
    (site.landing?.layout ?? (site.model.landing?.format === 'html' ? 'wide' : 'page')) === 'wide';
  return layout(site, {
    path: site.plan.overview,
    title: site.i18n.text('nav.overview'),
    crumbs: [{ label: site.i18n.text('nav.overview') }],
    main: `<article class="tdc-overview">${introduction.html}
${hasPackages ? packagesHtml(site) : ''}</article>`,
    toc: [
      ...introduction.toc,
      ...(hasPackages ? [{ id: 'packages', label: site.i18n.text('section.packages') }] : []),
    ],
    news: true,
    ...(isWide ? { wide: true } : {}),
  });
}
