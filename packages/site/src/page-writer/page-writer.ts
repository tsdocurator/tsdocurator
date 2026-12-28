/**
 * @fileoverview
 * @summary Writes the parts of a page: as an HTML document for the static site, or as a JSON record for a framework project.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { redirectHtml } from '../versions/index.ts';
import type { IPageRecord, IPageWriter, IRedirectRecord } from './page-writer.types.ts';
import { changeParts, documentHtml, recordText } from './page-writer.utils.ts';

/**
 * @summary Writes the pages of the static site: HTML documents.
 * @type {IPageWriter}
 * @internal
 */
export const HTML_WRITER: IPageWriter = Object.freeze<IPageWriter>({
  file: (path) => path,
  page: documentHtml,
  redirect: redirectHtml,
  // The addresses of the scripts are in the HTML too.
  lock: (page, { html }) => html(page),
  mark: (page, attribute) => page.replace('<html ', `<html ${attribute} `),
  hasNotFound: false,
});

/**
 * @summary Writes the pages of a framework project: JSON records with the same parts.
 * @type {IPageWriter}
 * @internal
 */
export const RECORD_WRITER: IPageWriter = Object.freeze<IPageWriter>({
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
});
