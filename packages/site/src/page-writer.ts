/**
 * @fileoverview
 * @summary Writes the parts of a page: as an HTML document for the static site, or as a JSON record for a framework project.
 * @description
 * The templates make the same parts for both outputs, so a framework project has the same pages
 * as the static site (section 18 of `docs/ARCHITECTURE.md`):
 *
 * ```text
 *   templates --> IPageParts --> HTML_WRITER   --> 1.0.0/en/tree.html        a document
 *                            \-> RECORD_WRITER --> 1.0.0/en/tree.html.json   a record, which an app shows
 * ```
 *
 * The addresses in the parts are relative to the page in both outputs. The client of an app
 * (`@tsdocurator/app`) changes them to addresses of the app.
 *
 * @example
 * Write a page as a document
 * ```ts
 * HTML_WRITER.page(parts); // '<!doctype html>\n<html lang="en" ...'
 * ```
 * @author MathAid
 */

import { escapeHtml, escapeUrl } from './html.ts';
import { relativeUrl } from './urls.ts';
import { redirectHtml } from './versions.ts';

/**
 * @summary One part of a page: a landmark with its name.
 * @public
 */
export interface IPageRegion {
  /** The name of the landmark, for screen readers. */
  readonly label: string;
  /** The HTML in the landmark. */
  readonly html: string;
}

/**
 * @summary The favicon of a page.
 * @public
 */
export interface IPageIcon {
  /** The output path of the image. */
  readonly path: string;
  /** The hash of the build that wrote the image, for its address. */
  readonly build: string;
  /** The media type, such as `image/svg+xml`. */
  readonly type: string;
  /** The sizes of the image, such as `32x32`, or `any` for an SVG. */
  readonly sizes?: string;
  /** The color scheme of the system that the image is for. Not there for the only favicon of a site. */
  readonly scheme?: 'light' | 'dark';
}

/**
 * @summary Everything that one page shows.
 * @public
 */
export interface IPageParts {
  /** The output path of the page, such as `1.0.0/en/tree.html`. */
  readonly path: string;
  /** The language of the page. */
  readonly lang: string;
  /** The direction of the text. */
  readonly dir: 'ltr' | 'rtl';
  /** The title of the document, as plain text. */
  readonly title: string;
  /** The columns: the sidebar and the rail, one wide column, or one column with no sidebar and no rail. */
  readonly layout: 'page' | 'wide' | 'single';
  /** The data attributes of the root element, for the scripts of the page. */
  readonly attributes: Readonly<Record<string, string>>;
  /** The same page in every language of the site: the output path, by locale. */
  readonly alternates: Readonly<Record<string, string>>;
  /** The favicon, or one for each color scheme with the light one last. */
  readonly icons?: readonly IPageIcon[];
  /** The font style sheet of the theme, when it has one. */
  readonly fonts?: string;
  /** The hash of the build, for the addresses of the styles and the scripts (R-18). */
  readonly build: string;
  /** The output paths of the style sheets. */
  readonly styles: readonly string[];
  /** The output paths of the scripts, in their order. The first ones run before the page shows. */
  readonly scripts: readonly string[];
  /** The text of the link that skips to the content. */
  readonly skip: string;
  /** The HTML of the banners at the start of the page. */
  readonly notice: string;
  /** The HTML in the header. */
  readonly header: string;
  /** The bar of the packages and the modules. A page of the root has none. */
  readonly bar?: IPageRegion;
  /** The sidebar. A page with one column has none. */
  readonly sidebar?: IPageRegion;
  /** The HTML in the main part: the breadcrumbs, the content and the footer. */
  readonly main: string;
  /** The contents of the page and the Appearance panel. A page with one column has none. */
  readonly rail?: IPageRegion;
  /** The floating pill with the social links, when the site has them. */
  readonly social?: IPageRegion;
}

/**
 * @summary A page as a JSON file: the content of `public/tsdocurator-data/<path>.json` in a framework project.
 * @public
 */
export interface IPageRecord extends Omit<IPageParts, 'build' | 'styles' | 'scripts'> {
  /** The version of the format. */
  readonly format: 1;
  /** The style sheets, relative to the folder of the data, with the hash of the build. */
  readonly styles: readonly string[];
  /** The scripts, relative to the folder of the data, with the hash of the build. */
  readonly scripts: readonly string[];
  /** The scripts that only the content server has, by their output path. Only a page of the protected folder has them. */
  readonly lockedScripts?: readonly string[];
}

/**
 * @summary A redirect as a JSON file: an address of `latest/`, a page that moved, or the root of the site.
 * @public
 */
export interface IRedirectRecord {
  /** The version of the format. */
  readonly format: 1;
  /** The output path of the target. */
  readonly redirect: string;
  /** The page that the reader wanted, when the target is another one. The target shows a note. */
  readonly was?: string;
  /** The output path of the target in each language, for the root: the reader gets their own language. */
  readonly locales?: Readonly<Record<string, string>>;
}

/**
 * @summary Writes the pages of a site in one format.
 * @internal
 */
export interface IPageWriter {
  /** Returns the path of the file of a page. */
  readonly file: (path: string) => string;
  /** Writes a page. */
  readonly page: (parts: IPageParts) => string;
  /** Writes a redirect. */
  readonly redirect: (from: string, to: string, was?: string) => string;
  /** Changes a page that is written already: the attributes of its HTML, and the scripts that need the token of the reader (see `lockAddresses`). */
  readonly lock: (page: string, change: IPageLock) => string;
  /** Adds a data attribute with no value to the root element of a page that is written already. */
  readonly mark: (page: string, attribute: string) => string;
  /** Writes the redirect of the root, with the target in each language. Default: the page of `version-pages.ts`. */
  readonly start?: (to: string, locales: Readonly<Record<string, string>>) => string;
  /** `true` when the site needs a page for an address that it does not have. The server of a static site has its own. */
  readonly hasNotFound: boolean;
}

/**
 * @summary What {@linkcode IPageWriter.lock} does with a page.
 * @internal
 */
export interface IPageLock {
  /** Changes a part of the HTML. */
  readonly html: (html: string) => string;
  /** Tells if an output path needs the token of the reader. */
  readonly isLocked: (path: string) => boolean;
}

/**
 * @summary The number of scripts at the start of `scripts` that must run before the page shows: the theme and the base script.
 * @type {number}
 */
const EARLY_SCRIPTS = 2;

/**
 * @summary Writes a page as an HTML document.
 * @param {IPageParts} parts The parts of the page.
 * @returns {string} The document.
 */
function documentHtml(parts: IPageParts): string {
  const url = (to: string): string => escapeUrl(relativeUrl(parts.path, to));
  // A file that changes with the build has the hash in its address (R-18).
  const built = (to: string): string => `${url(to)}?v=${parts.build}`;
  const root = relativeUrl(parts.path, 'index.html').replace(/index\.html$/, '') || './';
  const isPage = Object.keys(parts.attributes).length > 0;
  const attributes = Object.entries(isPage ? { 'data-root': root, ...parts.attributes } : {})
    .map(([name, value]) => (value === '' ? ` ${name}` : ` ${name}="${escapeHtml(value)}"`))
    .join('');
  const alternates = Object.entries(parts.alternates)
    .map(
      ([locale, path]) =>
        `<link rel="alternate" hreflang="${escapeHtml(locale)}" href="${url(path)}">`,
    )
    .join('\n');
  const icons = (parts.icons ?? []).map((icon) => {
    const scheme =
      icon.scheme === undefined
        ? ''
        : ` data-scheme="${icon.scheme}" media="(prefers-color-scheme: ${icon.scheme})"`;
    const sizes = icon.sizes === undefined ? '' : ` sizes="${escapeHtml(icon.sizes)}"`;
    return `<link rel="icon" href="${url(icon.path)}?v=${escapeUrl(icon.build)}" type="${escapeHtml(icon.type)}"${sizes}${scheme}>\n`;
  });
  const isGoogle = parts.fonts?.startsWith('https://fonts.googleapis.com/') === true;
  const fonts =
    parts.fonts === undefined
      ? ''
      : `${
          isGoogle && isPage
            ? '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
            : ''
        }<link rel="stylesheet" href="${escapeUrl(parts.fonts)}">\n`;
  const [theme, ...scripts] = parts.scripts.map(
    (path, index) =>
      `<script src="${built(path)}"${index < EARLY_SCRIPTS ? '' : ' defer'}></script>\n`,
  );
  const styles = parts.styles.map((path) => `<link rel="stylesheet" href="${built(path)}">\n`);
  const landmark = (name: string, region: IPageRegion | undefined, suffix = '\n'): string =>
    region === undefined
      ? ''
      : `<nav class="${name}" aria-label="${escapeHtml(region.label)}">${region.html}</nav>${suffix}`;
  return `<!doctype html>
<html lang="${escapeHtml(parts.lang)}" dir="${parts.dir}"${attributes}>
<head>
<meta charset="utf-8">
${parts.attributes['data-locked'] === undefined ? '' : '<meta name="robots" content="noindex">\n'}<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(parts.title)}</title>
${alternates}
${icons.join('')}${theme ?? ''}${fonts}${styles.join('')}${scripts.join('')}</head>
<body>
<a class="tdc-skip" href="#main">${escapeHtml(parts.skip)}</a>
${parts.notice}<header class="tdc-header">
${parts.header}
</header>
${landmark('tdc-bar', parts.bar)}<div class="tdc-layout${parts.layout === 'page' ? '' : ` tdc-layout-${parts.layout}`}">
${
  parts.sidebar === undefined
    ? ''
    : `<nav class="tdc-sidebar" id="tdc-nav" aria-label="${escapeHtml(parts.sidebar.label)}">${parts.sidebar.html}</nav>
`
}<main id="main" class="tdc-main" tabindex="-1">
${parts.main}
</main>
${
  parts.rail === undefined
    ? ''
    : `<aside class="tdc-rail" id="tdc-rail" aria-label="${escapeHtml(parts.rail.label)}">${parts.rail.html}</aside>
`
}</div>
${landmark('tdc-social', parts.social)}${isPage ? '\n' : ''}</body>
</html>
`;
}

/**
 * @summary Writes the pages of the static site: HTML documents.
 * @type {IPageWriter}
 * @internal
 */
export const HTML_WRITER: IPageWriter = {
  file: (path) => path,
  page: documentHtml,
  redirect: redirectHtml,
  // The addresses of the scripts are in the HTML too.
  lock: (page, { html }) => html(page),
  mark: (page, attribute) => page.replace('<html ', `<html ${attribute} `),
  hasNotFound: false,
};

/**
 * @summary Writes a record as the text of its file.
 * @param {IPageRecord | IRedirectRecord} record The record.
 * @returns {string} The text.
 */
function recordText(record: IPageRecord | IRedirectRecord): string {
  return `${JSON.stringify(record)}\n`;
}

/**
 * @summary Changes every part of a record that has HTML.
 * @param {IPageRecord} record The record.
 * @param {(html: string) => string} change Changes one part.
 * @returns {IPageRecord} The new record.
 */
function changeParts(record: IPageRecord, change: (html: string) => string): IPageRecord {
  const region = (name: 'bar' | 'sidebar' | 'rail' | 'social'): Partial<IPageRecord> => {
    const part = record[name];
    return part === undefined ? {} : { [name]: { ...part, html: change(part.html) } };
  };
  return {
    ...record,
    notice: change(record.notice),
    header: change(record.header),
    ...region('bar'),
    ...region('sidebar'),
    main: change(record.main),
    ...region('rail'),
    ...region('social'),
  };
}

/**
 * @summary Writes the pages of a framework project: JSON records with the same parts.
 * @type {IPageWriter}
 * @internal
 */
export const RECORD_WRITER: IPageWriter = {
  // The site has a versions.json already, so versions.html cannot take that name.
  file: (path) => `${path}.json`,
  page: ({ build, styles, scripts, ...parts }) => {
    const built = (path: string): string => `${path}?v=${build}`;
    const record: IPageRecord = {
      format: 1,
      ...parts,
      styles: styles.map(built),
      scripts: scripts.map(built),
    };
    return recordText(record);
  },
  redirect: (_from, to, was) => {
    const record: IRedirectRecord = {
      format: 1,
      redirect: to,
      ...(was === undefined ? {} : { was }),
    };
    return recordText(record);
  },
  lock: (page, { html, isLocked }) => {
    const record = JSON.parse(page) as IPageRecord;
    const needsToken = (script: string): boolean => isLocked(script.replace(/\?.*$/, ''));
    const locked = record.scripts.filter(needsToken);
    return recordText({
      ...changeParts(record, html),
      ...(locked.length === 0
        ? {}
        : {
            scripts: record.scripts.filter((script) => !needsToken(script)),
            lockedScripts: locked.map((script) => script.replace(/\?.*$/, '')),
          }),
    });
  },
  mark: (page, attribute) => {
    const record = JSON.parse(page) as IPageRecord;
    return recordText({ ...record, attributes: { ...record.attributes, [attribute]: '' } });
  },
  start: (to, locales) => recordText({ format: 1, redirect: to, locales }),
  hasNotFound: true,
};
