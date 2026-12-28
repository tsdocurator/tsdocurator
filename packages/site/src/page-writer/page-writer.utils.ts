/**
 * @fileoverview
 * @summary The helpers of the writers of a page.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { escapeHtml, escapeUrl } from '../html/index.ts';
import { relativeUrl } from '../urls/index.ts';
import { EARLY_SCRIPTS } from './page-writer.const.ts';
import type { IPageParts, IPageRecord, IPageRegion, IRedirectRecord } from './page-writer.types.ts';

/**
 * @summary Writes a page as an HTML document.
 * @param {IPageParts} parts The parts of the page.
 * @returns {string} The document.
 */
export function documentHtml(parts: IPageParts): string {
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
 * @summary Writes a record as the text of its file.
 * @param {IPageRecord | IRedirectRecord} record The record.
 * @returns {string} The text.
 */
export function recordText(record: IPageRecord | IRedirectRecord): string {
  return `${JSON.stringify(record)}\n`;
}

/**
 * @summary Changes every part of a record that has HTML.
 * @param {IPageRecord} record The record.
 * @param {(html: string) => string} change Changes one part.
 * @returns {IPageRecord} The new record.
 */
export function changeParts(record: IPageRecord, change: (html: string) => string): IPageRecord {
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
