/**
 * @fileoverview
 * @summary The frame of each page.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type { IBrandPlace } from '../brand/brand.types.ts';
import { brandHtml, brandIcons } from '../brand/index.ts';
import {
  accountHtml,
  appearanceHtml,
  headerLinksHtml,
  languageHtml,
  newsHtml,
  searchHtml,
  socialRegion,
  versionHtml,
} from '../header/index.ts';
import { escapeHtml, escapeUrl } from '../html/index.ts';
import { icon, localePath, navFileOf } from '../page-context/index.ts';
import { langAttributes } from '../resource-i18n/index.ts';
import { barRegion, sidebarHtml } from '../sidebar/index.ts';
import type { ISiteContext } from '../site.types.ts';
import { relativeUrl } from '../urls/index.ts';
import { NOT_FOUND } from './layout.const.ts';
import type { IShell, ITocEntry } from './layout.types.ts';

/**
 * @summary Writes the entries of "On this page", with the children of an entry in a nested list.
 * @param {readonly ITocEntry[]} entries The entries.
 * @returns {string} The HTML of the list items.
 */
function tocHtml(entries: readonly ITocEntry[]): string {
  const link = (entry: ITocEntry): string =>
    `<a href="#${escapeUrl(entry.id)}"${langAttributes(entry.lang)}>${escapeHtml(entry.label)}</a>`;
  return entries
    .map((entry) => {
      const children =
        entry.children === undefined || entry.children.length === 0
          ? ''
          : `<ul${entry.plain === true ? ' class="tdc-toc-plain"' : ''}>${tocHtml(entry.children)}</ul>`;
      return `<li>${link(entry)}${children}</li>`;
    })
    .join('');
}

/**
 * @summary Writes the shared layout of every page: a document, or a record for a framework project.
 * @param {ISiteContext} site The site.
 * @param {IShell} shell The parts of the page.
 * @returns {string} The file of the page.
 * @internal
 */
export function layout(site: ISiteContext, shell: IShell): string {
  const url = (to: string): string => escapeUrl(relativeUrl(shell.path, to));
  const { version } = site.plan;
  const crumbs = shell.crumbs
    .map((crumb, index) =>
      crumb.path === undefined || index === shell.crumbs.length - 1
        ? `<li${index === shell.crumbs.length - 1 ? ' aria-current="page"' : ''}>${escapeHtml(crumb.label)}</li>`
        : `<li><a href="${url(crumb.path)}">${escapeHtml(crumb.label)}</a></li>`,
    )
    .join('');
  const { t, text } = site.i18n;
  const notice = site.iconNotice
    ? `<div class="tdc-banner tdc-icons-notice" role="note">${icon('info')}<p>${t(
        'notice.icons',
        {},
        {
          package: '<code>@jetbrains/icons</code>',
          license: `<a href="${url(`${version}/assets/icons/LICENSE-jetbrains-icons.txt`)}">${t('notice.license')}</a>`,
        },
      )}</p><button type="button" class="tdc-banner-close" data-notice="icons" hidden>${icon('close', true)}${t('notice.close')}</button></div>\n`
    : '';
  const place: IBrandPlace = {
    folder: version,
    build: site.build,
    ...(site.brand === undefined ? {} : { brand: site.brand }),
  };
  const icons = brandIcons(place);
  const news = shell.news === true ? newsHtml(site) : '';
  const toc = tocHtml(
    news === '' ? shell.toc : [...shell.toc, { id: 'news', label: text('section.news') }],
  );
  const social = socialRegion(site);
  return site.writer.page({
    path: shell.path,
    lang: site.locale,
    dir: site.i18n.direction,
    title: text('site.pageTitle', { page: shell.title, site: site.title }),
    layout: shell.wide === true ? 'wide' : 'page',
    attributes: {
      'data-prefix': site.plan.prefix,
      'data-version': version,
      'data-build': site.build,
      'data-page': shell.path.slice(site.plan.prefix.length + 1),
      'data-guide': relativeUrl(shell.path, site.plan.guide),
      'data-cards': `${relativeUrl(shell.path, `${version}/data/cards/${site.locale}.js`)}?v=${site.build}`,
      ...(shell.isLocked === true ? { 'data-locked': '' } : {}),
    },
    alternates: Object.fromEntries(
      site.locales.map((locale) => [locale, localePath(site, shell.path, locale)]),
    ),
    ...(icons.length === 0 ? {} : { icons }),
    ...(site.fontsHref === undefined ? {} : { fonts: site.fontsHref }),
    build: site.build,
    styles: [`${version}/assets/css/site.css`],
    scripts: [
      `${version}/assets/js/theme.js`,
      `${version}/assets/js/base.js`,
      `${version}/data/i18n/${site.locale}.js`,
      `${version}/assets/js/versions.js`,
      ...(site.signIn === undefined ? [] : [site.signIn.data]),
      ...(shell.project === undefined ? [] : [`${version}/data/nav/${navFileOf(shell.project)}`]),
    ],
    skip: text('site.skip'),
    notice,
    header: `<a class="tdc-menu" href="#tdc-nav" aria-label="${t('nav.openNavigation')}">${icon('menu')}</a>
${brandHtml(place, site.title, url(site.plan.overview), url)}
<span class="tdc-spacer"></span>
${searchHtml(site, url)}
<span class="tdc-spacer"></span>
<nav class="tdc-header-links" aria-label="${t('nav.site')}">
${headerLinksHtml(site)}
${site.plan.resourceIndex === undefined ? '' : `<a href="${url(site.plan.resourceIndex)}"${shell.path === site.plan.resourceIndex ? ' aria-current="page"' : shell.resource === true ? ' aria-current="true"' : ''}>${icon('resources')}<span>${t('nav.resources')}</span></a>`}
<a href="${url(site.plan.tree)}"${shell.path === site.plan.tree ? ' aria-current="page"' : ''}>${icon('hierarchy')}<span>${t('nav.tree')}</span></a>
<a href="${url(site.plan.deprecated)}"${shell.path === site.plan.deprecated ? ' aria-current="page"' : ''}>${icon('deprecated')}<span>${t('nav.deprecated')}</span></a>
<a href="${url(site.plan.index)}"${shell.path === site.plan.index ? ' aria-current="page"' : ''}>${icon('index')}<span>${t('nav.index')}</span></a>
</nav>
${versionHtml(site, url)}
${languageHtml(site, shell)}
${accountHtml(site)}<a class="tdc-sheet-open" href="#tdc-rail" aria-label="${t('nav.contentsAndAppearance')}">${icon('appearance')}</a>`,
    bar: barRegion(site, shell),
    sidebar: {
      label: text('nav.symbols'),
      html: `
<a class="tdc-menu" href="#tdc-nav" aria-label="${t('nav.openSidebar')}">${icon('sidebar-expand')}</a>
<a class="tdc-drawer-close" href="#main" aria-label="${t('nav.closeNavigation')}">${icon('close')}</a>
${shell.sidebar ?? sidebarHtml(site, shell)}
`,
    },
    main: `<nav class="tdc-breadcrumbs" aria-label="${t('nav.breadcrumbs')}"><ol>${crumbs}</ol></nav>
${shell.main}
${news}
<footer class="tdc-footer"><p>${escapeHtml(site.footer)}</p></footer>`,
    rail: {
      label: text('nav.rail'),
      html: `<div>
<a class="tdc-drawer-close" href="#main" aria-label="${t('nav.closeSheet')}">${icon('close')}</a>
${toc === '' ? '' : `<h2 class="tdc-panel-title">${icon('contents')}${t('nav.onThisPage')}</h2>\n<ul class="tdc-toc">${toc}</ul>`}
${appearanceHtml(site)}
</div>`,
    },
    ...(social === undefined ? {} : { social }),
  });
}

/**
 * @summary Makes the page for an address that the site does not have. Only a framework project needs it.
 * @param {ISiteContext} site The site.
 * @returns {string} The file of the page.
 * @internal
 */
export function notFoundPage(site: ISiteContext): string {
  const { t, text } = site.i18n;
  const path = `${site.plan.prefix}/${NOT_FOUND}`;
  const title = text('notFound.title');
  const link = (to: string, key: string): string =>
    `<li><a href="${escapeUrl(relativeUrl(path, to))}">${t(key)}</a></li>`;
  return layout(site, {
    path,
    title,
    crumbs: [{ label: text('nav.overview'), path: site.plan.overview }, { label: title }],
    main: `<article class="tdc-overview">${titleHtml([], escapeHtml(title), '', false)}
<p>${t('notFound.text')}</p>
<ul>${link(site.plan.overview, 'nav.overview')}${link(site.plan.index, 'nav.index')}</ul></article>`,
    toc: [],
  });
}

/**
 * @summary Writes the title row of a page: the stacked icons, the name and the badges.
 * @param {readonly string[]} icons The icon names, from the main one. More than one stack like an avatar group.
 * @param {string} name The HTML of the name, already escaped.
 * @param {string} badges The HTML of the badges, or `''`.
 * @param {boolean} [code] `true` to set the name in code font. Default: `true`.
 * @returns {string} The HTML.
 * @internal
 */
export function titleHtml(
  icons: readonly string[],
  name: string,
  badges: string,
  code = true,
): string {
  const stack =
    icons.length === 0
      ? ''
      : `<span class="tdc-stack">${icons.map((each) => icon(each)).join('')}</span>`;
  return `<div class="tdc-title">${stack}<h1${code ? '' : ' class="tdc-heading-text"'}>${name}</h1>${badges}</div>`;
}
