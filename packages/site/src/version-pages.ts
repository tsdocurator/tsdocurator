/**
 * @fileoverview
 * @summary The root pages of the site: the redirect to the newest release, the list of every version, and the page of the past releases.
 * @description
 * ```text
 *   index.html             the newest release, in the language of the reader
 *   versions.html          every version, in the source language of the newest release
 *   versions.<locale>.html the same list in each language of the site
 *   releases.html          every past release, when the site knows them (see releases.ts)
 *   releases.<locale>.html the same page in each language of the site
 * ```
 *
 * The picker of the header reads `versions.json`. With no script, it is a link to one of these
 * lists. A build writes them again, for every language that any version has, so the link of
 * an old page works too.
 *
 * @example
 * The root pages of a site with one version
 * ```ts
 * rootPages({ list: versionList([record]), assets: record, footer: undefined, fontsHref: () => undefined });
 * ```
 * @author MathAid
 */

import { escapeHtml, escapeUrl } from './html.ts';
import { createTranslator, type ITranslator } from './i18n.ts';
import { languageName } from './languages.ts';
import { HTML_WRITER, type IPageWriter } from './page-writer.ts';
import { releaseSections } from './release-pages.ts';
import type { IRelease } from './releases.ts';
import type { IVersionEntry, IVersionList } from './versions.ts';

/**
 * @summary The options of {@linkcode rootPages}.
 * @internal
 */
export interface IRootOptions {
  /** The versions of the site. */
  readonly list: IVersionList;
  /** The past releases, the newest first. Default: none, and the site has no page of the releases. */
  readonly releases?: readonly IRelease[];
  /** The version whose styles the pages use. */
  readonly assets: Pick<IVersionEntry, 'folder' | 'build'>;
  /** The title of the site. Default: "Documentation" in the language of each page. */
  readonly title?: string;
  /** The text of the footer. Default: "Made with tsdocurator." in the language of each page. */
  readonly footer: string | undefined;
  /** Returns the font style sheet of a locale. */
  readonly fontsHref: (locale: string) => string | undefined;
  /** Writes the pages. Default: HTML documents. */
  readonly writer?: IPageWriter;
}

/**
 * @summary Returns the path of the list of the versions in a language.
 * @param {string} [locale] The locale. Default: the page in the source language of the newest release.
 * @returns {string} The output path.
 * @internal
 */
export function versionsPath(locale?: string): string {
  return locale === undefined ? 'versions.html' : `versions.${locale}.html`;
}

/**
 * @summary Returns the path of the page of the releases in a language.
 * @param {string} [locale] The locale. Default: the page in the source language of the newest release.
 * @returns {string} The output path.
 * @internal
 */
export function releasesPath(locale?: string): string {
  return locale === undefined ? 'releases.html' : `releases.${locale}.html`;
}

/**
 * @summary Returns the output path of the overview of a version.
 * @param {IVersionEntry} entry The version.
 * @param {string} locale The locale of the reader. A version without it opens in its source language.
 * @returns {string} The path.
 */
function overviewPath(entry: IVersionEntry, locale: string): string {
  const own = entry.locales.includes(locale) ? locale : (entry.locales[0] as string);
  return `${entry.folder}/${own}/index.html`;
}

/**
 * @summary Returns the address of the overview of a version.
 * @param {IVersionEntry} entry The version.
 * @param {string} locale The locale of the reader. A version without it opens in its source language.
 * @returns {string} The address, relative to the root.
 */
function overviewOf(entry: IVersionEntry, locale: string): string {
  return escapeUrl(overviewPath(entry, locale));
}

/**
 * @summary Makes the root page: it sends the browser to the newest release in the language of the reader, else in its source language.
 * @description
 * A short script compares `navigator.languages` with the locales of the version. With no
 * script, the refresh goes to the source language, and the page lists every language.
 * @param {IVersionEntry} latest The newest release.
 * @param {ReadonlyMap<string, ITranslator>} translators The translations, by locale.
 * @param {string} title The title of the site.
 * @returns {string} The HTML document.
 */
function redirectPage(
  latest: IVersionEntry,
  translators: ReadonlyMap<string, ITranslator>,
  title: string,
): string {
  const source = latest.locales[0] as string;
  const url = overviewOf(latest, source);
  const overviews = Object.fromEntries(
    latest.locales.map((locale) => [locale, overviewOf(latest, locale)]),
  );
  const links = latest.locales
    .map(
      (locale) =>
        `<li><a href="${overviewOf(latest, locale)}" hreflang="${escapeHtml(locale)}" lang="${escapeHtml(locale)}">${translators.get(locale)?.t('site.redirect') ?? ''}</a></li>`,
    )
    .join('');
  const pick =
    latest.locales.length < 2
      ? ''
      : `<script>(function(){var o=${JSON.stringify(overviews).replace(/</g, '\\u003c')},w=navigator.languages||[navigator.language||''];
for(var i=0;i<w.length;i++){var t=String(w[i]).toLowerCase();for(var p=0;p<2;p++){for(var l in o){var k=l.toLowerCase();if(p?t.split('-')[0]===k.split('-')[0]:t===k){location.replace(o[l]);return;}}}}})();</script>\n`;
  return `<!doctype html>
<html lang="${escapeHtml(source)}">
<head>
<meta charset="utf-8">
${pick}<meta http-equiv="refresh" content="0; url=${url}">
<title>${escapeHtml(title)}</title>
</head>
<body>
<ul>${links}</ul>
</body>
</html>
`;
}

/**
 * @summary Writes a date of the list in a language.
 * @param {string | undefined} date The date, `YYYY-MM-DD`.
 * @param {string} locale The locale.
 * @returns {string} The HTML, or `''` for a version with no date.
 */
function dateHtml(date: string | undefined, locale: string): string {
  if (date === undefined) {
    return '';
  }
  const text = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  );
  return `<time datetime="${escapeHtml(date)}">${escapeHtml(text)}</time>`;
}

/**
 * @summary One root page: its title, its content, and its path in each language.
 */
interface IRootPage {
  /** The title. */
  readonly title: string;
  /** The HTML under the title. */
  readonly body: string;
  /** Returns the path of the page in a language. */
  readonly pathOf: (locale: string) => string;
}

/**
 * @summary Makes a page of the root, with the header, the styles and the footer of the site.
 * @param {IRootOptions} options The options.
 * @param {readonly string[]} locales Every locale that has the page.
 * @param {ITranslator} i18n The translations of the page.
 * @param {IRootPage} page The page.
 * @returns {string} The HTML document.
 */
function rootPage(
  options: IRootOptions,
  locales: readonly string[],
  i18n: ITranslator,
  page: IRootPage,
): string {
  const { list, assets } = options;
  const { locale } = i18n;
  const latest = newestOf(list);
  const title = options.title ?? i18n.text('site.defaultTitle');
  const fonts = options.fontsHref(locale);
  const initial = [...title.replace(/^[^\p{L}\p{N}]+/u, '')][0]?.toUpperCase() ?? 'A';
  return (options.writer ?? HTML_WRITER).page({
    path: page.pathOf(locale),
    lang: locale,
    dir: i18n.direction,
    title: i18n.text('site.pageTitle', { page: page.title, site: title }),
    layout: 'single',
    // The base script does nothing on this page, so it needs no data.
    attributes: {},
    alternates: Object.fromEntries(locales.map((each) => [each, page.pathOf(each)])),
    ...(fonts === undefined ? {} : { fonts }),
    build: assets.build,
    styles: [`${assets.folder}/assets/css/site.css`],
    scripts: [`${assets.folder}/assets/js/theme.js`],
    skip: i18n.text('site.skip'),
    notice: '',
    header: `<a class="tdc-brand" href="${overviewOf(latest, locale)}"><span class="tdc-logo" aria-hidden="true">${escapeHtml(initial)}</span><span class="tdc-brand-name">${escapeHtml(title)}</span></a>`,
    main: `<article class="tdc-overview"><div class="tdc-title"><h1 class="tdc-heading-text">${escapeHtml(page.title)}</h1></div>
${page.body}</article>
<footer class="tdc-footer"><p>${escapeHtml(options.footer ?? i18n.text('site.footer'))}</p></footer>`,
  });
}

/**
 * @summary Returns the version of the alias `latest` in a list.
 * @param {IVersionList} list The list. It has a version.
 * @returns {IVersionEntry} The version.
 */
function newestOf(list: IVersionList): IVersionEntry {
  return list.versions.find((entry) => entry.folder === list.aliases['latest']) as IVersionEntry;
}

/**
 * @summary Makes the page with every version of the site, in one language.
 * @param {IRootOptions} options The options.
 * @param {readonly string[]} locales Every locale that has a list.
 * @param {ITranslator} i18n The translations of the page.
 * @returns {string} The HTML document.
 */
function versionsPage(
  options: IRootOptions,
  locales: readonly string[],
  i18n: ITranslator,
): string {
  const { list } = options;
  const { t, locale } = i18n;
  const newest = list.aliases['latest'];
  const rows = list.versions
    .map((entry) => {
      const label =
        entry.kind === 'channel' && entry.version !== entry.folder
          ? `${entry.folder} (${entry.version})`
          : entry.version;
      const tag =
        entry.folder === newest
          ? ` <span class="tdc-version-tag">${t('version.newest')}</span>`
          : '';
      const languages = entry.locales
        .map(
          (each) =>
            `<a href="${overviewOf(entry, each)}" hreflang="${escapeHtml(each)}" lang="${escapeHtml(each)}">${escapeHtml(languageName(each))}</a>`,
        )
        .join(', ');
      return `<tr><th scope="row"><a href="${overviewOf(entry, locale)}"><bdi>${escapeHtml(label)}</bdi></a>${tag}</th><td>${t(`version.kind.${entry.kind}`)}</td><td>${dateHtml(entry.date, locale)}</td><td>${languages}</td></tr>`;
    })
    .join('\n');
  const releases =
    (options.releases ?? []).length === 0
      ? ''
      : `<p><a href="${escapeUrl(releasesPath(locale))}">${t('release.open')}</a></p>\n`;
  return rootPage(options, locales, i18n, {
    title: i18n.text('version.title'),
    pathOf: versionsPath,
    body: `<div class="tdc-table-wrap" tabindex="0"><table class="tdc-table"><thead><tr><th scope="col">${t('version.label')}</th><th scope="col">${t('version.kind')}</th><th scope="col">${t('version.date')}</th><th scope="col">${t('version.languages')}</th></tr></thead><tbody>
${rows}
</tbody></table></div>
${releases}`,
  });
}

/**
 * @summary Makes the page with every past release, in one language.
 * @param {IRootOptions} options The options, with the releases.
 * @param {readonly string[]} locales Every locale that has the page.
 * @param {ITranslator} i18n The translations of the page.
 * @returns {string} The HTML document.
 */
function releasesPage(
  options: IRootOptions,
  locales: readonly string[],
  i18n: ITranslator,
): string {
  const { list, releases = [] } = options;
  const { t, locale } = i18n;
  const sections = releaseSections(releases, {
    i18n,
    source: newestOf(list).locales[0] as string,
    docsOf: (version) => {
      const entry = list.versions.find((each) => each.folder === version);
      return entry === undefined ? undefined : overviewOf(entry, locale);
    },
    dateHtml: (date) => dateHtml(date, locale),
  });
  return rootPage(options, locales, i18n, {
    title: i18n.text('release.title'),
    pathOf: releasesPath,
    body: `<p><a href="${escapeUrl(versionsPath(locale))}">${t('version.all')}</a></p>
${sections}
`,
  });
}

/**
 * @summary Makes the root pages of a site.
 * @param {IRootOptions} options The versions, the title and the styles.
 * @returns {Map<string, string>} The files, by output path. Empty for a site with no version.
 * @internal
 */
export function rootPages(options: IRootOptions): Map<string, string> {
  const files = new Map<string, string>();
  const { list } = options;
  if (list.versions.length === 0) {
    return files;
  }
  const latest = newestOf(list);
  const source = latest.locales[0] as string;
  const locales = [...new Set([source, ...list.versions.flatMap((entry) => entry.locales)])];
  const translators = new Map(
    locales.map((locale) => [locale, createTranslator({ locale, source })] as const),
  );
  const sourceTexts = translators.get(source) as ITranslator;
  const pages = [
    [versionsPath, versionsPage] as const,
    ...((options.releases ?? []).length === 0 ? [] : [[releasesPath, releasesPage] as const]),
  ];
  for (const [pathOf, pageOf] of pages) {
    for (const [locale, i18n] of translators) {
      files.set(pathOf(locale), pageOf(options, locales, i18n));
    }
    files.set(pathOf(), files.get(pathOf(source)) as string);
  }
  const start = options.writer?.start;
  files.set(
    'index.html',
    start === undefined
      ? redirectPage(latest, translators, options.title ?? sourceTexts.text('site.defaultTitle'))
      : start(
          overviewPath(latest, source),
          Object.fromEntries(
            latest.locales.map((locale) => [locale, overviewPath(latest, locale)]),
          ),
        ),
  );
  return files;
}
